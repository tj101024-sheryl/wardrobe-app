"""訪客帳號：總數上限與過期自動清理。

規則：
- 每位訪客都是獨立的新帳號（is_guest=True），不會登入任何既有帳號。
- 同時存在的訪客超過 GUEST_MAX_ACTIVE（預設 200）就拒絕建立（503）。
- 建立超過 GUEST_TTL_HOURS（預設 24 小時）的訪客會連同資料與圖片一起刪除。
- 清理在啟動時執行一次，之後每小時執行一次。
"""

from __future__ import annotations

import threading
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

from sqlalchemy.orm import Session

from .. import config
from ..config import CUTOUT_DIR, SHARE_DIR, UPLOAD_DIR
from ..database import SessionLocal
from ..models import (
    Category,
    Comment,
    ContentCategory,
    Follow,
    InspirationItem,
    InspirationItemTag,
    Item,
    Like,
    MakeupCrop,
    MakeupRecipe,
    MakeupRecipeItem,
    Outfit,
    OutfitItem,
    OutfitProduct,
    User,
    VerificationCode,
    WearLog,
)


def count_active_guests(db: Session) -> int:
    return db.query(User).filter(User.is_guest.is_(True)).count()


def _naive_utc(value: datetime) -> datetime:
    if value.tzinfo is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


def _file_names_for_guests(db: Session, guest_ids: list[int]) -> set[str]:
    names: set[str] = set()
    if not guest_ids:
        return names

    def add(value: object) -> None:
        if isinstance(value, str) and value.strip():
            names.add(value.strip().rstrip("/").split("/")[-1])

    items = db.query(Item).filter(Item.user_id.in_(guest_ids)).all()
    for item in items:
        add(item.image_path)
        add(item.cutout_path)
    outfits = db.query(Outfit).filter(Outfit.user_id.in_(guest_ids)).all()
    for outfit in outfits:
        add(outfit.cover_path)
        add(outfit.photo_path)
        add(outfit.makeup_photo_path)
        add(outfit.video_url)
        for entry in outfit.media or []:
            if isinstance(entry, str):
                add(entry)
            elif isinstance(entry, dict):
                for value in entry.values():
                    add(value)
    for recipe in (
        db.query(MakeupRecipe).filter(MakeupRecipe.user_id.in_(guest_ids)).all()
    ):
        add(recipe.cover_path)
    for user in db.query(User).filter(User.id.in_(guest_ids)).all():
        add(user.avatar_path)
    return names


def _delete_guests(
    db: Session, guests: list[User], dirs: tuple[Path, Path, Path]
) -> dict:
    ids = [g.id for g in guests]
    if not ids:
        return {"guests": 0, "files": 0}

    file_names = _file_names_for_guests(db, ids)

    outfit_ids = [
        row.id
        for row in db.query(Outfit.id).filter(Outfit.user_id.in_(ids)).all()
    ]
    recipe_ids = [
        row.id
        for row in db.query(MakeupRecipe.id)
        .filter(MakeupRecipe.user_id.in_(ids))
        .all()
    ]
    inspo_ids = [
        row.id
        for row in db.query(InspirationItem.id)
        .filter(InspirationItem.user_id.in_(ids))
        .all()
    ]
    if outfit_ids:
        db.query(OutfitItem).filter(OutfitItem.outfit_id.in_(outfit_ids)).delete(
            synchronize_session=False
        )
        db.query(OutfitProduct).filter(
            OutfitProduct.outfit_id.in_(outfit_ids)
        ).delete(synchronize_session=False)
        db.query(MakeupCrop).filter(MakeupCrop.outfit_id.in_(outfit_ids)).delete(
            synchronize_session=False
        )
        db.query(Like).filter(Like.outfit_id.in_(outfit_ids)).delete(
            synchronize_session=False
        )
        db.query(Comment).filter(Comment.outfit_id.in_(outfit_ids)).delete(
            synchronize_session=False
        )
    if recipe_ids:
        db.query(MakeupRecipeItem).filter(
            MakeupRecipeItem.recipe_id.in_(recipe_ids)
        ).delete(synchronize_session=False)
    if inspo_ids:
        db.query(InspirationItemTag).filter(
            InspirationItemTag.item_id.in_(inspo_ids)
        ).delete(synchronize_session=False)

    db.query(WearLog).filter(WearLog.user_id.in_(ids)).delete(
        synchronize_session=False
    )
    db.query(Item).filter(Item.user_id.in_(ids)).delete(synchronize_session=False)
    db.query(Outfit).filter(Outfit.user_id.in_(ids)).delete(
        synchronize_session=False
    )
    db.query(MakeupRecipe).filter(MakeupRecipe.user_id.in_(ids)).delete(
        synchronize_session=False
    )
    db.query(InspirationItem).filter(InspirationItem.user_id.in_(ids)).delete(
        synchronize_session=False
    )
    db.query(Category).filter(Category.user_id.in_(ids)).delete(
        synchronize_session=False
    )
    db.query(ContentCategory).filter(ContentCategory.user_id.in_(ids)).delete(
        synchronize_session=False
    )
    db.query(VerificationCode).filter(VerificationCode.user_id.in_(ids)).delete(
        synchronize_session=False
    )
    db.query(Like).filter(Like.user_id.in_(ids)).delete(
        synchronize_session=False
    )
    db.query(Comment).filter(Comment.user_id.in_(ids)).delete(
        synchronize_session=False
    )
    db.query(Follow).filter(
        (Follow.follower_id.in_(ids)) | (Follow.following_id.in_(ids))
    ).delete(synchronize_session=False)
    db.query(User).filter(User.id.in_(ids)).delete(synchronize_session=False)

    removed_files = 0
    for folder in dirs:
        for name in file_names:
            path = folder / Path(name).name
            if path.is_file():
                try:
                    path.unlink()
                    removed_files += 1
                except OSError:
                    pass
    return {"guests": len(ids), "files": removed_files}


def cleanup_guests(
    db: Session,
    *,
    upload_dir: Path = UPLOAD_DIR,
    cutout_dir: Path = CUTOUT_DIR,
    share_dir: Path = SHARE_DIR,
    ttl_hours: float | None = None,
    now: datetime | None = None,
) -> dict:
    """刪除超過 TTL 的訪客帳號與其資料、圖片。回傳 {guests, files}。"""
    hours = config.GUEST_TTL_HOURS if ttl_hours is None else ttl_hours
    moment = _naive_utc(now or datetime.now(timezone.utc))
    cutoff = moment - timedelta(hours=hours)
    guests = [
        user
        for user in db.query(User).filter(User.is_guest.is_(True)).all()
        if _naive_utc(user.created_at) < cutoff
    ]
    result = _delete_guests(db, guests, (upload_dir, cutout_dir, share_dir))
    return result


def run_cleanup() -> dict:
    """用預設資料庫跑一次清理並記錄 log。"""
    db = SessionLocal()
    try:
        result = cleanup_guests(db)
        db.commit()
        print(
            f"[guest-cleanup] removed guests={result['guests']} "
            f"files={result['files']}",
            flush=True,
        )
        return result
    except Exception as exc:
        db.rollback()
        print(f"[guest-cleanup] failed: {exc}", flush=True)
        return {"guests": 0, "files": 0, "error": str(exc)}
    finally:
        db.close()


def start_cleanup_thread(
    interval_seconds: float = 3600, first_delay_seconds: float = 0
) -> None:
    def loop() -> None:
        if first_delay_seconds:
            time.sleep(first_delay_seconds)
        while True:
            try:
                run_cleanup()
            except Exception:
                pass
            time.sleep(interval_seconds)

    threading.Thread(target=loop, daemon=True, name="guest-cleanup").start()
