from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload, selectinload
from starlette.concurrency import run_in_threadpool

from ..auth import get_current_user
from ..config import INSPIRATION_DIR
from ..database import get_db
from ..inspiration_config import (
    KIND_LABEL,
    SUBCATEGORIES,
    SUBCATEGORY_LABELS,
    valid_subcategory,
)
from ..models import (
    InspirationItem,
    InspirationItemTag,
    Item,
    Outfit,
    OutfitItem,
    OutfitProduct,
    User,
)
from ..schemas import (
    InspirationCreate,
    InspirationItemOut,
    InspirationPreviewIn,
    InspirationPreviewOut,
    InspirationSaveOut,
    InspirationTagIn,
    InspirationTagOut,
    InspirationUpdate,
    InspirationUploadOut,
)
from ..services import ai_detect
from ..services.inspiration import (
    copy_feed_cover,
    cover_filename,
    delete_cover,
    download_cover,
    media_type_for,
    normalize_url,
    platform_of,
    preview,
    save_upload,
)
from ..services.social import can_view_makeup, can_view_outfit

router = APIRouter(prefix="/inspiration", tags=["inspiration"])

SOURCE_TYPES = {"xhs", "instagram", "threads", "feed", "upload", "other_link"}
CONTENT_TYPES = {"image_text", "video", "tutorial"}
STATUSES = {"saved", "inbox", "detached", "source_deleted"}


def _clean_kind(value: str) -> str:
    if value not in KIND_LABEL:
        raise HTTPException(400, "靈感庫類型不正確")
    return value


def _clean_source(value: str) -> str:
    return value if value in SOURCE_TYPES else "other_link"


def _clean_content_type(value: str) -> str:
    return value if value in CONTENT_TYPES else "image_text"


def _to_out(
    item: InspirationItem,
    outfit_match_count: int = 0,
    makeup_match_count: int = 0,
) -> InspirationItemOut:
    cover = (
        f"/api/inspiration/{item.id}/cover"
        if item.cover_path
        else item.cover_url
    )
    tags = sorted(item.tags, key=lambda row: (row.kind != "outfit", row.id))
    return InspirationItemOut(
        id=item.id,
        source_type=item.source_type,
        source_url=item.source_url,
        feed_post_id=item.feed_post_id,
        creator_name=item.creator_name or "",
        title=item.title,
        cover_url=cover,
        content_type=item.content_type,
        note=item.note,
        status=item.status,
        tags=[
            InspirationTagOut(kind=row.kind, subcategory=row.subcategory)
            for row in tags
        ],
        outfit_match_count=outfit_match_count,
        makeup_match_count=makeup_match_count,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


def _owned(db: Session, user: User, item_id: int) -> InspirationItem:
    item = (
        db.query(InspirationItem)
        .options(selectinload(InspirationItem.tags))
        .filter(
            InspirationItem.id == item_id,
            InspirationItem.user_id == user.id,
        )
        .first()
    )
    if not item:
        raise HTTPException(404, "找不到這則靈感")
    return item


def _validate_tags(tags: list[InspirationTagIn]) -> list[InspirationTagIn]:
    cleaned: list[InspirationTagIn] = []
    seen: set[str] = set()
    for tag in tags:
        kind = _clean_kind(tag.kind)
        if kind in seen:
            continue
        seen.add(kind)
        subcategory = (tag.subcategory or "").strip() or None
        if not valid_subcategory(kind, subcategory):
            raise HTTPException(400, "子分類不正確")
        cleaned.append(InspirationTagIn(kind=kind, subcategory=subcategory))
    return cleaned


def _merge_tags(
    db: Session, item: InspirationItem, tags: list[InspirationTagIn]
) -> None:
    existing = {row.kind: row for row in item.tags}
    for tag in _validate_tags(tags):
        row = existing.get(tag.kind)
        if row:
            if tag.subcategory:
                row.subcategory = tag.subcategory
        else:
            db.add(
                InspirationItemTag(
                    item_id=item.id,
                    kind=tag.kind,
                    subcategory=tag.subcategory,
                )
            )


def _replace_tags(
    db: Session, item: InspirationItem, tags: list[InspirationTagIn]
) -> None:
    cleaned = _validate_tags(tags)
    existing = {row.kind: row for row in item.tags}
    wanted = {tag.kind: tag for tag in cleaned}
    for kind, row in existing.items():
        if kind not in wanted:
            db.delete(row)
            item.tags.remove(row)
    for kind, tag in wanted.items():
        row = existing.get(kind)
        if row:
            row.subcategory = tag.subcategory
        else:
            db.add(
                InspirationItemTag(
                    item_id=item.id,
                    kind=kind,
                    subcategory=tag.subcategory,
                )
            )


def _auto_status(item: InspirationItem) -> str:
    if not item.tags:
        return "detached"
    if any(not row.subcategory for row in item.tags):
        return "inbox"
    return "saved"


def _find_existing(
    db: Session,
    user: User,
    source_url: str | None,
    feed_post_id: int | None,
) -> InspirationItem | None:
    query = db.query(InspirationItem).options(
        selectinload(InspirationItem.tags)
    )
    if feed_post_id is not None:
        return query.filter(
            InspirationItem.user_id == user.id,
            InspirationItem.feed_post_id == feed_post_id,
        ).first()
    if source_url:
        return query.filter(
            InspirationItem.user_id == user.id,
            InspirationItem.source_url == source_url,
        ).first()
    return None


def _apply_cover(db: Session, item: InspirationItem, data: InspirationCreate) -> None:
    token = cover_filename(data.cover_token) if data.cover_token else None
    if token and (INSPIRATION_DIR / token).exists():
        item.cover_path = token
        return
    if data.cover_url:
        downloaded = download_cover(data.cover_url)
        if downloaded:
            item.cover_path = downloaded
        else:
            item.cover_url = data.cover_url


@router.get("/config")
def inspiration_config():
    return {
        "kinds": [
            {"key": kind, "label": label} for kind, label in KIND_LABEL.items()
        ],
        "subcategories": {
            kind: [
                {"key": key, "label": label} for key, label in values
            ]
            for kind, values in SUBCATEGORIES.items()
        },
        "subcategory_labels": SUBCATEGORY_LABELS,
    }


@router.get("/feed-ids", response_model=list[int])
def saved_feed_ids(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(InspirationItem.feed_post_id)
        .filter(
            InspirationItem.user_id == user.id,
            InspirationItem.feed_post_id.isnot(None),
            InspirationItem.status != "detached",
        )
        .all()
    )
    return [row[0] for row in rows if row[0] is not None]


@router.get("/feed-map")
def saved_feed_map(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(InspirationItem.id, InspirationItem.feed_post_id)
        .filter(
            InspirationItem.user_id == user.id,
            InspirationItem.feed_post_id.isnot(None),
            InspirationItem.status != "detached",
        )
        .all()
    )
    return [
        {"outfit_id": outfit_id, "item_id": item_id}
        for item_id, outfit_id in rows
        if outfit_id is not None
    ]


@router.post("/preview", response_model=InspirationPreviewOut)
def preview_link(
    data: InspirationPreviewIn,
    user: User = Depends(get_current_user),
):
    return preview(data.url)


@router.post("/upload", response_model=InspirationUploadOut)
async def upload_cover(
    file: UploadFile = File(...),
    user: User = Depends(get_current_user),
):
    content = await file.read()
    if len(content) > 10_000_000:
        raise HTTPException(400, "圖片不可超過 10MB")
    content_type = (file.content_type or "").lower()
    if content_type and not content_type.startswith("image/"):
        raise HTTPException(400, "只接受圖片檔")
    check = await run_in_threadpool(ai_detect.check_image, content)
    if ai_detect.should_block(check):
        raise HTTPException(422, ai_detect.block_message(check, "圖片"))
    token = save_upload(content, content_type, file.filename or "image.jpg")
    return InspirationUploadOut(cover_token=token)


def _match_counts(
    outfit: Outfit, my_items: list[Item]
) -> tuple[int, int]:
    outfit_categories = {
        row.item.category for row in outfit.items if row.item.category
    }
    outfit_colors = {
        row.item.color_family or row.item.color
        for row in outfit.items
        if (row.item.color_family or row.item.color)
    }
    makeup_categories = {
        row.item.category
        for row in outfit.products
        if row.item.item_type in {"makeup", "skincare"} and row.item.category
    }
    makeup_brands = {
        row.item.brand.strip().lower()
        for row in outfit.products
        if row.item.item_type in {"makeup", "skincare"}
        and row.item.brand.strip()
    }
    outfit_count = 0
    makeup_count = 0
    for my_item in my_items:
        if my_item.item_type in {"clothes", "accessories"}:
            if (
                my_item.category in outfit_categories
                or (my_item.color_family or my_item.color) in outfit_colors
            ):
                outfit_count += 1
        elif my_item.item_type in {"makeup", "skincare"}:
            if (
                my_item.category in makeup_categories
                or my_item.brand.strip().lower() in makeup_brands
            ):
                makeup_count += 1
    return outfit_count, makeup_count


@router.get("", response_model=list[InspirationItemOut])
def list_inspiration(
    kind: str | None = Query(None),
    subcategory: str | None = Query(None),
    content_type: str | None = Query(None),
    source: str | None = Query(None),
    inbox: bool = Query(False),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = (
        db.query(InspirationItem)
        .options(selectinload(InspirationItem.tags))
        .filter(
            InspirationItem.user_id == user.id,
            InspirationItem.status != "detached",
        )
    )
    if kind:
        query = query.join(InspirationItemTag).filter(
            InspirationItemTag.kind == _clean_kind(kind)
        )
        if subcategory:
            query = query.filter(
                InspirationItemTag.subcategory == subcategory
            )
    if content_type:
        query = query.filter(
            InspirationItem.content_type == _clean_content_type(content_type)
        )
    if source:
        query = query.filter(InspirationItem.source_type == source)
    if inbox:
        query = query.filter(InspirationItem.status == "inbox")
    rows = query.order_by(InspirationItem.created_at.desc()).all()
    feed_ids = {
        row.feed_post_id for row in rows if row.feed_post_id is not None
    }
    feed_outfits: dict[int, Outfit] = {}
    my_items: list[Item] = []
    if feed_ids:
        feed_rows = (
            db.query(Outfit)
            .options(
                joinedload(Outfit.items).joinedload(OutfitItem.item),
                joinedload(Outfit.products).joinedload(OutfitProduct.item),
            )
            .filter(Outfit.id.in_(feed_ids))
            .all()
        )
        feed_outfits = {row.id: row for row in feed_rows}
        my_items = (
            db.query(Item).filter(Item.user_id == user.id).all()
        )
    seen: set[int] = set()
    result: list[InspirationItemOut] = []
    for row in rows:
        if row.id in seen:
            continue
        seen.add(row.id)
        outfit_count = 0
        makeup_count = 0
        if row.feed_post_id and row.feed_post_id in feed_outfits:
            outfit_count, makeup_count = _match_counts(
                feed_outfits[row.feed_post_id], my_items
            )
        result.append(
            _to_out(
                row,
                outfit_match_count=outfit_count,
                makeup_match_count=makeup_count,
            )
        )
    return result


@router.post("", response_model=InspirationSaveOut)
def create_inspiration(
    data: InspirationCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    source_url = normalize_url(data.source_url or "") or None
    feed_post_id = data.feed_post_id
    if data.source_type == "feed" and feed_post_id is None:
        raise HTTPException(400, "動態來源缺少貼文 id")
    if not feed_post_id and not source_url and not data.cover_token:
        raise HTTPException(400, "請提供連結、動態或圖片")

    existing = _find_existing(db, user, source_url, feed_post_id)
    if existing:
        _merge_tags(db, existing, data.tags)
        if data.title and (not existing.title or existing.status == "detached"):
            existing.title = data.title.strip()
        if data.note and not existing.note:
            existing.note = data.note
        if not existing.cover_path and not existing.cover_url:
            _apply_cover(db, existing, data)
        if data.status in {"saved", "inbox"}:
            existing.status = data.status
        elif existing.status == "detached":
            existing.status = "saved"
        db.commit()
        db.refresh(existing)
        return InspirationSaveOut(item=_to_out(existing), created=False)

    if not data.tags:
        raise HTTPException(400, "至少要選擇穿搭或妝容")

    item = InspirationItem(
        user_id=user.id,
        source_type=_clean_source(data.source_type),
        source_url=source_url,
        feed_post_id=feed_post_id,
        title=data.title.strip()[:500],
        content_type=_clean_content_type(data.content_type),
        note=data.note,
        status=data.status if data.status in {"saved", "inbox"} else "saved",
    )
    db.add(item)
    db.flush()
    _apply_cover(db, item, data)
    _merge_tags(db, item, data.tags)
    db.commit()
    db.refresh(item)
    return InspirationSaveOut(item=_to_out(item), created=True)


@router.patch("/{item_id}", response_model=InspirationItemOut)
def update_inspiration(
    item_id: int,
    data: InspirationUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = _owned(db, user, item_id)
    payload = data.model_dump(exclude_unset=True)
    if "title" in payload and payload["title"] is not None:
        item.title = payload["title"].strip()[:500]
    if "note" in payload and payload["note"] is not None:
        item.note = payload["note"]

    tags_changed = False
    if data.tags is not None:
        _replace_tags(db, item, data.tags)
        tags_changed = True
    if data.remove_kind:
        kind = _clean_kind(data.remove_kind)
        for row in list(item.tags):
            if row.kind == kind:
                db.delete(row)
                item.tags.remove(row)
        tags_changed = True

    if data.status is not None:
        if data.status not in STATUSES:
            raise HTTPException(400, "狀態不正確")
        item.status = data.status
    elif tags_changed:
        db.flush()
        db.refresh(item)
        item.status = _auto_status(item)

    db.commit()
    db.refresh(item)
    return _to_out(item)


@router.delete("/{item_id}")
def delete_inspiration(
    item_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = _owned(db, user, item_id)
    delete_cover(item.cover_path)
    db.delete(item)
    db.commit()
    return {"ok": True}


@router.get("/{item_id}/cover")
def get_inspiration_cover(
    item_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = _owned(db, user, item_id)
    if not item.cover_path:
        raise HTTPException(404, "沒有封面")
    path = INSPIRATION_DIR / Path(item.cover_path).name
    if not path.exists():
        raise HTTPException(404, "封面檔案不存在")
    return FileResponse(path, media_type=media_type_for(path.name))


def _feed_kinds(outfit: Outfit) -> set[str]:
    kinds: set[str] = set()
    if "outfit" in (outfit.content_types or []) or outfit.items:
        kinds.add("outfit")
    if {"makeup", "skincare"} & set(outfit.content_types or []):
        kinds.add("makeup")
    if any(
        row.item.item_type in {"makeup", "skincare"}
        for row in outfit.products
    ):
        kinds.add("makeup")
    if not kinds:
        kinds.add("outfit")
    return kinds


def _feed_subcategory(outfit: Outfit, kind: str) -> str | None:
    if kind == "outfit":
        occasion = outfit.occasion or ""
        mapping = {
            "上班": "commute",
            "通勤": "commute",
            "約會": "date",
            "運動": "sport",
            "旅行": "travel",
            "正式": "formal",
            "面試": "formal",
        }
        if occasion in mapping:
            return mapping[occasion]
        if "review" in (outfit.content_types or []):
            return "item"
        return None
    if "tutorial" in (outfit.content_types or []):
        return "tutorial"
    if "review" in (outfit.content_types or []):
        return "review"
    return None


@router.post("/from-feed/{outfit_id}", response_model=InspirationSaveOut)
def save_from_feed(
    outfit_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outfit = (
        db.query(Outfit)
        .options(
            joinedload(Outfit.owner),
            joinedload(Outfit.items),
            joinedload(Outfit.products).joinedload(OutfitProduct.item),
        )
        .filter(Outfit.id == outfit_id)
        .first()
    )
    if not outfit or not can_view_outfit(db, outfit, user):
        raise HTTPException(404, "找不到這則動態")

    existing = _find_existing(db, user, None, outfit.id)
    kinds = _feed_kinds(outfit)
    if existing:
        _merge_tags(
            db,
            existing,
            [
                InspirationTagIn(
                    kind=kind, subcategory=_feed_subcategory(outfit, kind)
                )
                for kind in kinds
            ],
        )
        if existing.status in {"detached", "source_deleted"}:
            existing.status = "saved"
        db.commit()
        db.refresh(existing)
        return InspirationSaveOut(item=_to_out(existing), created=False)

    cover = None
    if "outfit" in kinds:
        cover = copy_feed_cover(outfit.photo_path)
    if not cover and can_view_makeup(db, outfit, user):
        cover = copy_feed_cover(outfit.makeup_photo_path)

    content_type = "image_text"
    if "tutorial" in (outfit.content_types or []):
        content_type = "tutorial"
    elif outfit.video_url:
        content_type = "video"

    item = InspirationItem(
        user_id=user.id,
        source_type="feed",
        feed_post_id=outfit.id,
        creator_name=outfit.owner.username if outfit.owner else "",
        title=(outfit.title or f"{outfit.owner.username} 的分享")[:500],
        cover_path=cover,
        content_type=content_type,
        status="saved",
    )
    db.add(item)
    db.flush()
    _merge_tags(
        db,
        item,
        [
            InspirationTagIn(
                kind=kind, subcategory=_feed_subcategory(outfit, kind)
            )
            for kind in kinds
        ],
    )
    db.commit()
    db.refresh(item)
    return InspirationSaveOut(item=_to_out(item), created=True)
