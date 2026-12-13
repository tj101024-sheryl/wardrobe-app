"""使用者資料匯出／匯入（含圖片）。

匯出：把「目前登入者」的單品、穿搭/貼文、妝容、分類、標籤與對應圖片
打包成一個 zip。不含密碼、不含其他帳號。

匯入：只新增與更新，**不會刪除任何資料、也不會動 users 表**。
所有匯入的資料都歸屬到「執行匯入的帳號」，舊 id 一律重新編號。
"""

from __future__ import annotations

import hashlib
import io
import json
import shutil
import uuid
import zipfile
from datetime import datetime
from pathlib import Path

from sqlalchemy.orm import Session

from ..config import CUTOUT_DIR, DB_PATH, SHARE_DIR, UPLOAD_DIR
from ..models import (
    Category,
    ContentCategory,
    Item,
    MakeupRecipe,
    MakeupRecipeItem,
    Outfit,
    OutfitItem,
    OutfitProduct,
    User,
)

EXPORT_VERSION = 1

ITEM_SKIP = {"id", "user_id", "created_at"}
OUTFIT_SKIP = {"id", "user_id", "post_id", "created_at", "published_at"}
RECIPE_SKIP = {"id", "user_id", "created_at", "updated_at"}

IMAGE_SUFFIXES = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".gif",
    ".avif",
    ".mp4",
    ".mov",
    ".m4v",
    ".webm",
}


# ---------------------------------------------------------------- helpers


def _basename(value: object) -> str | None:
    """把 'abc.jpg' 或 '/files/uploads/abc.jpg' 都轉成 'abc.jpg'。"""
    if not isinstance(value, str):
        return None
    name = value.strip().rstrip("/").split("/")[-1]
    if not name:
        return None
    if Path(name).suffix.lower() not in IMAGE_SUFFIXES:
        return None
    if ".." in name:
        return None
    return name


def _row_dict(obj) -> dict:
    out = {}
    for column in obj.__table__.columns:
        value = getattr(obj, column.name)
        if isinstance(value, datetime):
            value = value.isoformat()
        out[column.name] = value
    return out


def _apply(row: dict, model, skip: set[str], **overrides) -> dict:
    payload = {}
    for column in model.__table__.columns:
        name = column.name
        if name in skip:
            continue
        if name not in row:
            continue
        value = row[name]
        if name in overrides:
            continue
        if column.type.__class__.__name__ in {"DateTime"} and isinstance(value, str):
            try:
                value = datetime.fromisoformat(value)
            except ValueError:
                continue
        payload[name] = value
    payload.update(overrides)
    return payload


def _new_name(original: str) -> str:
    suffix = Path(original).suffix.lower() or ".jpg"
    return f"{uuid.uuid4().hex}{suffix}"


def _sha(raw: bytes, name: str) -> str:
    digest = hashlib.sha256()
    digest.update(raw)
    digest.update(b"\x00")
    digest.update(name.encode("utf-8"))
    return digest.hexdigest()


def _existing_item_hashes(db: Session, user: User, upload_dir: Path) -> set[str]:
    hashes: set[str] = set()
    for item in db.query(Item).filter(Item.user_id == user.id).all():
        path = upload_dir / item.image_path
        if not path.exists():
            continue
        try:
            hashes.add(_sha(path.read_bytes(), (item.name or "").strip()))
        except OSError:
            continue
    return hashes


def _collect_referenced_files(
    items: list[Item],
    outfits: list[Outfit],
    recipes: list[MakeupRecipe],
    *,
    upload_dir: Path,
    cutout_dir: Path,
    share_dir: Path,
) -> dict[str, Path]:
    """回傳 {檔名: 實際路徑}，找不到的檔案自動忽略。"""
    found: dict[str, Path] = {}

    def add(value: object) -> None:
        name = _basename(value)
        if not name or name in found:
            return
        for folder in (upload_dir, cutout_dir, share_dir):
            candidate = folder / name
            if candidate.exists():
                found[name] = candidate
                return

    for item in items:
        add(item.image_path)
        add(item.cutout_path)
    for recipe in recipes:
        add(recipe.cover_path)
    for outfit in outfits:
        add(outfit.cover_path)
        add(outfit.photo_path)
        add(outfit.makeup_photo_path)
        add(outfit.video_url)
        media = outfit.media or []
        if isinstance(media, list):
            for entry in media:
                if isinstance(entry, str):
                    add(entry)
                elif isinstance(entry, dict):
                    for value in entry.values():
                        add(value)
    return found


# ---------------------------------------------------------------- export


def export_zip(
    db: Session,
    user: User,
    *,
    upload_dir: Path = UPLOAD_DIR,
    cutout_dir: Path = CUTOUT_DIR,
    share_dir: Path = SHARE_DIR,
) -> bytes:
    items = db.query(Item).filter(Item.user_id == user.id).all()
    outfits = db.query(Outfit).filter(Outfit.user_id == user.id).all()
    recipes = (
        db.query(MakeupRecipe).filter(MakeupRecipe.user_id == user.id).all()
    )
    categories = db.query(Category).filter(Category.user_id == user.id).all()
    content = (
        db.query(ContentCategory)
        .filter(ContentCategory.user_id == user.id)
        .all()
    )

    files = _collect_referenced_files(
        items,
        outfits,
        recipes,
        upload_dir=upload_dir,
        cutout_dir=cutout_dir,
        share_dir=share_dir,
    )

    item_payload = []
    for item in items:
        row = _row_dict(item)
        item_payload.append(row)

    outfit_payload = []
    for outfit in outfits:
        row = _row_dict(outfit)
        row["item_links"] = [
            {
                "item_id": link.item_id,
                "role": link.role,
                "x": link.x,
                "y": link.y,
                "scale": link.scale,
                "rotation": link.rotation,
                "z_index": link.z_index,
            }
            for link in outfit.items
        ]
        row["product_item_ids"] = [p.item_id for p in outfit.products]
        outfit_payload.append(row)

    recipe_payload = []
    for recipe in recipes:
        row = _row_dict(recipe)
        row["item_links"] = [
            {"item_id": link.item_id, "position": link.position}
            for link in recipe.items
        ]
        recipe_payload.append(row)

    category_keys = {c.id: c.key for c in categories}
    category_payload = [
        {
            "item_type": c.item_type,
            "key": c.key,
            "label": c.label,
            "position": c.position,
            "parent_key": category_keys.get(c.parent_id) if c.parent_id else None,
        }
        for c in categories
    ]
    content_payload = [
        {
            "kind": c.kind,
            "key": c.key,
            "name": c.name,
            "is_system": c.is_system,
            "position": c.position,
        }
        for c in content
    ]

    data = {
        "version": EXPORT_VERSION,
        "exported_at": datetime.now().isoformat(timespec="seconds"),
        "owner": {"username": user.username},
        "items": item_payload,
        "outfits": outfit_payload,
        "recipes": recipe_payload,
        "categories": category_payload,
        "content_categories": content_payload,
        "files": sorted(files.keys()),
    }

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr(
            "data.json", json.dumps(data, ensure_ascii=False, indent=1)
        )
        for name, path in files.items():
            try:
                archive.write(path, f"files/{name}")
            except OSError:
                continue
    buffer.seek(0)
    return buffer.read()


# ---------------------------------------------------------------- import


def _copy_from_zip(
    archive: zipfile.ZipFile,
    entry: str,
    target_dir: Path,
    copied: list[Path],
) -> str | None:
    try:
        raw = archive.read(entry)
    except KeyError:
        return None
    name = _new_name(entry)
    target_dir.mkdir(parents=True, exist_ok=True)
    path = target_dir / name
    path.write_bytes(raw)
    copied.append(path)
    return name


def _rewrite(value, name_map: dict[str, str]):
    """把 JSON 內任何指向舊檔名的字串換成新檔名。"""
    if isinstance(value, str):
        base = value.rstrip("/").split("/")[-1]
        if base in name_map:
            prefix = value[: len(value) - len(base)]
            return f"{prefix}{name_map[base]}"
        return value
    if isinstance(value, list):
        return [_rewrite(v, name_map) for v in value]
    if isinstance(value, dict):
        return {k: _rewrite(v, name_map) for k, v in value.items()}
    return value


def _backup_database(db_path: Path) -> str | None:
    if not db_path.exists():
        return None
    backup = db_path.with_name(
        f"{db_path.stem}.backup-import-{datetime.now():%Y%m%d-%H%M%S}{db_path.suffix}"
    )
    try:
        shutil.copy2(db_path, backup)
    except OSError:
        return None
    return backup.name


def import_zip(
    db: Session,
    user: User,
    blob: bytes,
    *,
    dry_run: bool = False,
    upload_dir: Path = UPLOAD_DIR,
    cutout_dir: Path = CUTOUT_DIR,
    db_path: Path = DB_PATH,
) -> dict:
    try:
        archive_handle = zipfile.ZipFile(io.BytesIO(blob))
    except zipfile.BadZipFile:
        raise ValueError("這不是有效的 zip 備份檔")

    with archive_handle as archive:
        try:
            data = json.loads(archive.read("data.json").decode("utf-8"))
        except KeyError:
            raise ValueError("壓縮檔缺少 data.json")
        except json.JSONDecodeError:
            raise ValueError("data.json 格式錯誤")

        names = set(archive.namelist())
        item_rows = data.get("items") or []
        outfit_rows = data.get("outfits") or []
        recipe_rows = data.get("recipes") or []
        category_rows = data.get("categories") or []
        content_rows = data.get("content_categories") or []

        existing_hashes = _existing_item_hashes(db, user, upload_dir)
        existing_outfits = {
            ((row.title or "").strip(), (row.date or "").strip())
            for row in db.query(Outfit).filter(Outfit.user_id == user.id).all()
        }
        existing_recipes = {
            (row.name or "").strip()
            for row in db.query(MakeupRecipe)
            .filter(MakeupRecipe.user_id == user.id)
            .all()
        }
        existing_categories = {
            (row.item_type, row.key)
            for row in db.query(Category)
            .filter(Category.user_id == user.id)
            .all()
        }
        existing_content = {
            (row.kind, row.key or row.name)
            for row in db.query(ContentCategory)
            .filter(ContentCategory.user_id == user.id)
            .all()
        }

        result = {
            "dry_run": dry_run,
            "added": {
                "items": 0,
                "outfits": 0,
                "recipes": 0,
                "categories": 0,
                "content_categories": 0,
                "files": 0,
            },
            "skipped": {
                "items": 0,
                "outfits": 0,
                "recipes": 0,
                "duplicates": 0,
                "missing_files": 0,
                "empty_outfits": 0,
            },
            "backup": None,
        }

        copied: list[Path] = []
        name_map: dict[str, str] = {}
        item_map: dict[int, int] = {}

        try:
            # --- 單品
            for row in item_rows:
                old_id = row.get("id")
                name = (row.get("name") or "").strip()
                image = _basename(row.get("image_path"))
                entry = f"files/{image}" if image else ""
                if not image or entry not in names:
                    result["skipped"]["items"] += 1
                    result["skipped"]["missing_files"] += 1
                    continue
                raw = archive.read(entry)
                digest = _sha(raw, name)
                if digest in existing_hashes:
                    result["skipped"]["duplicates"] += 1
                    continue

                if dry_run:
                    result["added"]["items"] += 1
                    existing_hashes.add(digest)
                    if isinstance(old_id, int):
                        item_map[old_id] = -len(item_map) - 1
                    continue

                image_name = _copy_from_zip(archive, entry, upload_dir, copied)
                if not image_name:
                    result["skipped"]["items"] += 1
                    continue
                name_map[image] = image_name

                cutout = _basename(row.get("cutout_path"))
                cutout_name = None
                if cutout and f"files/{cutout}" in names:
                    cutout_name = _copy_from_zip(
                        archive, f"files/{cutout}", cutout_dir, copied
                    )
                    if cutout_name:
                        name_map[cutout] = cutout_name

                payload = _apply(
                    _rewrite(row, name_map),
                    Item,
                    ITEM_SKIP,
                    user_id=user.id,
                    image_path=image_name,
                    cutout_path=cutout_name,
                )
                item = Item(**payload)
                db.add(item)
                db.flush()
                if isinstance(old_id, int):
                    item_map[old_id] = item.id
                existing_hashes.add(digest)
                result["added"]["items"] += 1

            # --- 穿搭 / 貼文
            for row in outfit_rows:
                title = (row.get("title") or "").strip()
                date = (row.get("date") or "").strip()
                if (title, date) in existing_outfits:
                    result["skipped"]["outfits"] += 1
                    result["skipped"]["duplicates"] += 1
                    continue

                # 這筆穿搭引用的單品如果全部被略過（缺圖/重複），留著只會變成空穿搭。
                links = row.get("item_links") or []
                resolved = [
                    item_map.get(link.get("item_id"))
                    for link in links
                    if isinstance(link, dict)
                ]
                if links and not any(resolved):
                    result["skipped"]["outfits"] += 1
                    result["skipped"]["empty_outfits"] += 1
                    continue

                photo_names: dict[str, str] = {}
                for field, folder in (
                    ("cover_path", upload_dir),
                    ("photo_path", upload_dir),
                    ("makeup_photo_path", upload_dir),
                    ("video_url", upload_dir),
                ):
                    original = _basename(row.get(field))
                    if not original or f"files/{original}" not in names:
                        continue
                    if dry_run:
                        continue
                    new = _copy_from_zip(
                        archive, f"files/{original}", folder, copied
                    )
                    if new:
                        photo_names[original] = new
                        name_map[original] = new

                if dry_run:
                    result["added"]["outfits"] += 1
                    existing_outfits.add((title, date))
                    continue

                payload = _apply(
                    _rewrite(row, name_map),
                    Outfit,
                    OUTFIT_SKIP,
                    user_id=user.id,
                )
                for field in ("cover_path", "photo_path", "makeup_photo_path"):
                    original = _basename(row.get(field))
                    payload[field] = photo_names.get(original) if original else None
                outfit = Outfit(**payload)
                db.add(outfit)
                db.flush()

                for link in row.get("item_links") or []:
                    new_item_id = item_map.get(link.get("item_id"))
                    if not new_item_id:
                        continue
                    db.add(
                        OutfitItem(
                            outfit_id=outfit.id,
                            item_id=new_item_id,
                            role=link.get("role") or "",
                            x=link.get("x") or 0,
                            y=link.get("y") or 0,
                            scale=link.get("scale") or 1,
                            rotation=link.get("rotation") or 0,
                            z_index=link.get("z_index") or 0,
                        )
                    )
                for old_item_id in row.get("product_item_ids") or []:
                    new_item_id = item_map.get(old_item_id)
                    if not new_item_id:
                        continue
                    db.add(
                        OutfitProduct(outfit_id=outfit.id, item_id=new_item_id)
                    )

                existing_outfits.add((title, date))
                result["added"]["outfits"] += 1

            # --- 妝容配方
            for row in recipe_rows:
                name = (row.get("name") or "").strip()
                if name and name in existing_recipes:
                    result["skipped"]["recipes"] += 1
                    result["skipped"]["duplicates"] += 1
                    continue

                cover = _basename(row.get("cover_path"))
                if cover and f"files/{cover}" in names and not dry_run:
                    new_cover = _copy_from_zip(
                        archive, f"files/{cover}", upload_dir, copied
                    )
                    if new_cover:
                        name_map[cover] = new_cover

                if dry_run:
                    result["added"]["recipes"] += 1
                    if name:
                        existing_recipes.add(name)
                    continue

                payload = _apply(
                    _rewrite(row, name_map),
                    MakeupRecipe,
                    RECIPE_SKIP,
                    user_id=user.id,
                )
                recipe = MakeupRecipe(**payload)
                db.add(recipe)
                db.flush()

                for link in row.get("item_links") or []:
                    new_item_id = item_map.get(link.get("item_id"))
                    if not new_item_id:
                        continue
                    db.add(
                        MakeupRecipeItem(
                            recipe_id=recipe.id,
                            item_id=new_item_id,
                            position=link.get("position") or 0,
                        )
                    )
                if name:
                    existing_recipes.add(name)
                result["added"]["recipes"] += 1

            # --- 分類
            created_categories: dict[tuple[str, str], int] = {}
            for row in category_rows:
                key = (row.get("item_type"), row.get("key"))
                if key in existing_categories:
                    continue
                if dry_run:
                    result["added"]["categories"] += 1
                    existing_categories.add(key)
                    continue
                category = Category(
                    user_id=user.id,
                    item_type=row.get("item_type") or "clothes",
                    key=row.get("key") or "",
                    label=row.get("label") or "",
                    position=row.get("position") or 0,
                    parent_id=None,
                )
                db.add(category)
                db.flush()
                created_categories[key] = category.id
                existing_categories.add(key)
                result["added"]["categories"] += 1

            if not dry_run:
                for row in category_rows:
                    parent_key = row.get("parent_key")
                    if not parent_key:
                        continue
                    category_id = created_categories.get(
                        (row.get("item_type"), row.get("key"))
                    )
                    parent_id = created_categories.get(
                        (row.get("item_type"), parent_key)
                    )
                    if category_id and parent_id:
                        db.query(Category).filter(
                            Category.id == category_id
                        ).update({"parent_id": parent_id})

            # --- 內容分類
            for row in content_rows:
                key = (row.get("kind"), row.get("key") or row.get("name"))
                if key in existing_content:
                    continue
                if dry_run:
                    result["added"]["content_categories"] += 1
                    existing_content.add(key)
                    continue
                db.add(
                    ContentCategory(
                        user_id=user.id,
                        kind=row.get("kind") or "outfit",
                        key=row.get("key") or "",
                        name=row.get("name") or "",
                        is_system=False,
                        position=row.get("position") or 0,
                    )
                )
                existing_content.add(key)
                result["added"]["content_categories"] += 1

            result["added"]["files"] = len(copied)

            if dry_run:
                db.rollback()
                return result

            backup_name = _backup_database(db_path)
            result["backup"] = backup_name
            db.commit()
            return result

        except Exception:
            db.rollback()
            for path in copied:
                try:
                    path.unlink(missing_ok=True)
                except OSError:
                    pass
            raise
