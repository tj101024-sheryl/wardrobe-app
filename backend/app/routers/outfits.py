from datetime import date, datetime
from calendar import monthrange
import asyncio
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload, object_session

from ..auth import get_current_user
from ..config import UPLOAD_DIR
from ..database import get_db
from ..models import (
    Comment,
    InspirationItem,
    Item,
    Like,
    MakeupCrop,
    Outfit,
    OutfitItem,
    OutfitProduct,
    User,
    ThermalProfile,
    WearLog,
    WearSample,
    WeatherSnapshot,
)
from ..color_utils import COLOR_FAMILIES
from ..schemas import (
    AutoComposeIn,
    AutoComposeOut,
    AutoOutfitOut,
    CommentIn,
    CommentOut,
    LikeOut,
    OutfitCalendarDay,
    OutfitCreate,
    OutfitItemIn,
    OutfitOut,
    OutfitTodayOut,
    OutfitUpdate,
    OutfitWearIn,
    OutfitWearOut,
    MakeupCropOut,
    MakeupCropsIn,
    ProductMergeIn,
    RecordSaveIn,
    RecordSaveOut,
    RecommendationGroupsOut,
    UserBrief,
    WeatherOut,
    WeatherRecommendOut,
)
from ..services.recommend import auto_compose, recommendation_groups
from ..services.thermal import (
    apply_thermal,
    combined_offset,
    implied_offset,
    learned_offset,
    outfit_warmth,
)
from ..services.share_image import generate_share_image, share_text
from ..services.social import can_view_makeup, can_view_outfit
from ..services.weather import fetch_weather, manual_weather
from ..taxonomy import (
    ACCESSORY_KIND_IDS,
    AUDIENCE_IDS,
    BODY_IDS,
    GROUP_IDS,
    HAIR_LENGTH_IDS,
    OCCASION_IDS,
    SKIN_IDS,
    STYLE_IDS,
    TAG_IDS,
    TOPIC_IDS,
    TOPIC_GROUPS,
    clean_ids,
)
from .auth import _avatar_url
from .items import item_to_out

router = APIRouter(prefix="/outfits", tags=["outfits"])

VISIBILITIES = {"public", "followers", "private"}
MAKEUP_PARTS = {"eye", "lip", "blush", "base"}
AUDIENCES = {"male", "female", "unisex"}
CONTENT_TYPES = {
    "outfit",
    "makeup",
    "skincare",
    "hair",
    "accessories",
    "life",
    "tutorial",
    "review",
    "unboxing",
    "vlog",
    "thoughts",
    "comparison",
    "remake",
    "inspiration",
    "question",
    "deal",
    "secondhand",
    "sustainable",
    "date",
    "work",
    "travel",
    "sport",
    "season",
    "fragrance",
    "home",
}
TOPICS = {"outfit", "makeup", "skincare", "hair", "accessories", "life"}
TAGS = {
    "tutorial",
    "review",
    "unboxing",
    "vlog",
    "thoughts",
    "comparison",
    "remake",
    "inspiration",
    "question",
    "deal",
    "secondhand",
    "sustainable",
    "date",
    "work",
    "travel",
    "sport",
    "season",
    "fragrance",
    "home",
}
KINDS = {"post", "record"}
SOURCES = {"post", "record"}
DEFAULT_LAYOUTS = {
    1: "1A",
    2: "2A",
    3: "3A",
    4: "4A",
    5: "5A",
    6: "6A",
    7: "7A",
    8: "8A",
    9: "9A",
}
LAYOUT_IDS = {
    "1A",
    "1B",
    "2A",
    "2B",
    "2C",
    "3A",
    "3B",
    "3C",
    "3D",
    "3E",
    "4A",
    "4B",
    "4C",
    "4D",
    "5A",
    "5B",
    "5C",
    "5D",
    "6A",
    "6B",
    "6C",
    "6D",
    "7A",
    "7B",
    "7C",
    "8A",
    "8B",
    "8C",
    "9A",
    "9B",
    "9C",
}
STYLES = {
    "japanese",
    "korean",
    "western",
    "natural",
    "special",
    "street",
    "minimal",
    "sweet",
    "sporty",
    "casual",
}
LEVELS = {"beginner", "advanced"}
BODY_TYPES = {"plus", "chubby", "petite", "tall", "pear", "apple", "standard"}
MAKEUP_LOOKS = {"natural", "refined", "bold"}


def _clean_values(values: list[str] | None, allowed: set[str]) -> list[str]:
    if not values:
        return []
    cleaned: list[str] = []
    for value in values:
        if value in allowed and value not in cleaned:
            cleaned.append(value)
    return cleaned


def _content_types(values: list[str] | None) -> list[str]:
    cleaned = _clean_values(values, CONTENT_TYPES)
    return cleaned or ["outfit"]


def _clean_photo(value: str | None) -> str | None:
    if not value:
        return None
    name = Path(str(value).replace("\\", "/")).name
    if name.startswith("files"):
        raise HTTPException(400, "照片路徑不正確")
    if not (UPLOAD_DIR / name).exists():
        raise HTTPException(400, "找不到上傳的照片，請重新上傳")
    return name


def _photo_url(value: str | None) -> str | None:
    return f"/files/uploads/{value}" if value else None


def _delete_photo(value: str | None) -> None:
    if not value:
        return
    target = UPLOAD_DIR / Path(value).name
    if target.exists():
        target.unlink()


def _topics(values: list[str] | None) -> list[str]:
    return _clean_values(values, TOPICS)[:2]


def _tags(values: list[str] | None) -> list[str]:
    return clean_ids(values, TAG_IDS)


def _media(values: list[str] | None) -> list[str]:
    cleaned: list[str] = []
    for value in values or []:
        path = _clean_photo(value)
        if path and path not in cleaned:
            cleaned.append(path)
        if len(cleaned) >= 9:
            break
    return cleaned


def _layout_for(value: str | None, count: int) -> str:
    value = (value or "").strip()
    if value in LAYOUT_IDS and value[:1] == str(count):
        return value
    return DEFAULT_LAYOUTS.get(count, "")


def _derive_topics(content_types: list[str]) -> list[str]:
    return [value for value in content_types if value in TOPICS][:2]


def _derive_tags(content_types: list[str]) -> list[str]:
    return [value for value in content_types if value in TAGS]


def _today() -> str:
    return date.today().isoformat()


def _clean_list(values: list[str] | None, limit: int) -> list[str]:
    cleaned: list[str] = []
    for value in values or []:
        name = str(value).strip()
        if name and name not in cleaned:
            cleaned.append(name)
    return cleaned[:limit]


def _day(value: str) -> str:
    try:
        return datetime.strptime(value, "%Y-%m-%d").date().isoformat()
    except (ValueError, TypeError):
        raise HTTPException(400, "日期格式應為 YYYY-MM-DD")


def _owned(db: Session, user: User, outfit_id: int) -> Outfit:
    outfit = (
        db.query(Outfit)
        .options(
            joinedload(Outfit.owner),
            joinedload(Outfit.items).joinedload(OutfitItem.item),
            joinedload(Outfit.products).joinedload(OutfitProduct.item),
        )
        .filter(Outfit.id == outfit_id, Outfit.user_id == user.id)
        .first()
    )
    if not outfit:
        raise HTTPException(404, "找不到這套穿搭")
    return outfit


def _visible(db: Session, user: User, outfit_id: int) -> Outfit:
    outfit = (
        db.query(Outfit)
        .options(
            joinedload(Outfit.owner),
            joinedload(Outfit.items).joinedload(OutfitItem.item),
            joinedload(Outfit.products).joinedload(OutfitProduct.item),
        )
        .filter(Outfit.id == outfit_id)
        .first()
    )
    if not outfit or not can_view_outfit(db, outfit, user):
        raise HTTPException(404, "找不到這套穿搭")
    return outfit


def ensure_record(db: Session, user: User, day: str) -> Outfit:
    record = (
        db.query(Outfit)
        .filter(
            Outfit.user_id == user.id,
            Outfit.kind == "record",
            Outfit.date == day,
        )
        .first()
    )
    if record is not None:
        return record
    record = Outfit(
        user_id=user.id,
        date=day,
        title="",
        notes="",
        kind="record",
        source="record",
        audience="unisex",
        status="worn" if day <= _today() else "scheduled",
        styles=[],
        body_types=[],
        makeup_looks=[],
        weather={},
        canvas_data={},
        layout_mode="list",
    )
    db.add(record)
    db.flush()
    return record


def merge_record_products(
    db: Session, user: User, record: Outfit, item_ids: list[int]
) -> None:
    existing = {row.item_id for row in record.products}
    for item_id in item_ids:
        if item_id in existing:
            continue
        item = db.get(Item, item_id)
        if (
            not item
            or item.user_id != user.id
            or item.item_type not in {"makeup", "skincare"}
        ):
            continue
        db.add(OutfitProduct(outfit_id=record.id, item_id=item_id))
        existing.add(item_id)
    db.flush()


def _to_out(outfit: Outfit, viewer: User | None = None) -> OutfitOut:
    out = OutfitOut.model_validate(outfit)
    out.owner = UserBrief.model_validate(outfit.owner)
    out.owner.display_name = (
        outfit.owner.display_name or outfit.owner.username
    )
    out.owner.avatar_url = _avatar_url(outfit.owner)
    out.weather = outfit.weather or {}
    is_record = (outfit.kind or "post") == "record"
    audiences = clean_ids(outfit.audiences, AUDIENCE_IDS) or (
        [outfit.audience] if outfit.audience in AUDIENCE_IDS else []
    )
    out.audiences = audiences
    out.audience = audiences[0] if audiences else "unisex"
    out.content_types = _content_types(outfit.content_types)
    out.styles = (
        [str(value) for value in (outfit.styles or []) if str(value).strip()]
        if is_record
        else clean_ids(outfit.styles, STYLE_IDS, 8)
    )
    out.level = outfit.level if outfit.level in LEVELS else "beginner"
    out.body_types = clean_ids(outfit.body_types, BODY_IDS)
    out.makeup_looks = _clean_values(outfit.makeup_looks, MAKEUP_LOOKS)
    out.skin_types = clean_ids(outfit.skin_types, SKIN_IDS)
    out.hair_lengths = clean_ids(outfit.hair_lengths, HAIR_LENGTH_IDS)
    out.accessory_kinds = clean_ids(
        outfit.accessory_kinds, ACCESSORY_KIND_IDS
    )
    out.video_url = outfit.video_url or None
    out.makeup_visibility = outfit.makeup_visibility or "public"
    out.photo_url = _photo_url(outfit.photo_path)
    out.makeup_photo_url = _photo_url(outfit.makeup_photo_path)
    media = [_photo_url(value) for value in (outfit.media or [])]
    out.media = [value for value in media if value]
    out.topics = _topics(outfit.topics)
    out.tags = clean_ids(outfit.tags, TAG_IDS)
    out.layout_id = outfit.layout_id or _layout_for("", len(out.media))
    out.cover_url = _photo_url(outfit.cover_path)
    out.kind = outfit.kind if outfit.kind in KINDS else "post"
    out.source = outfit.source if outfit.source in SOURCES else "post"
    out.season = outfit.season or ""
    out.weather_tag = outfit.weather_tag or ""
    out.occasions = (
        [
            str(value)
            for value in (outfit.occasions or [])
            if str(value).strip()
        ]
        if is_record
        else clean_ids(outfit.occasions, OCCASION_IDS)
    ) or (
        [outfit.occasion]
        if outfit.occasion and not is_record
        else []
    )
    out.seasons = [
        str(value) for value in (outfit.seasons or []) if str(value).strip()
    ] or ([outfit.season] if outfit.season else [])
    out.weather_tags = [
        str(value)
        for value in (outfit.weather_tags or [])
        if str(value).strip()
    ] or ([outfit.weather_tag] if outfit.weather_tag else [])
    out.temp_c = outfit.temp_c
    out.weather_confirmed = bool(outfit.weather_confirmed)
    out.is_hidden = bool(outfit.is_hidden)
    out.post_id = outfit.post_id
    for row_out, row in zip(out.items, outfit.items):
        row_out.item = item_to_out(row.item)
    for row_out, row in zip(out.products, outfit.products):
        row_out.item = item_to_out(row.item)
    out.like_count = len(outfit.likes)
    out.comment_count = len(outfit.comments)
    if viewer is not None:
        out.liked_by_me = any(
            like.user_id == viewer.id for like in outfit.likes
        )
        out.is_owner = outfit.user_id == viewer.id
        session = object_session(outfit)
        if session is not None:
            out.saved_by_me = (
                session.query(InspirationItem.id)
                .filter(
                    InspirationItem.user_id == viewer.id,
                    InspirationItem.feed_post_id == outfit.id,
                    InspirationItem.status != "detached",
                )
                .first()
                is not None
            )
        if session is not None and not can_view_makeup(
            session, outfit, viewer
        ):
            out.products = []
            out.makeup_photo_url = None
            out.makeup_hidden = True
    return out


def _base_query(db: Session, user: User):
    return (
        db.query(Outfit)
        .options(
            joinedload(Outfit.owner),
            joinedload(Outfit.items).joinedload(OutfitItem.item),
            joinedload(Outfit.products).joinedload(OutfitProduct.item),
        )
        .filter(Outfit.user_id == user.id)
    )


def _sync_items(
    db: Session, user: User, outfit: Outfit, rows
) -> None:
    for old in list(outfit.items):
        db.delete(old)
    db.flush()
    seen: set[int] = set()
    for row in rows:
        if row.item_id in seen:
            continue
        seen.add(row.item_id)
        item = db.get(Item, row.item_id)
        if not item or item.user_id != user.id:
            raise HTTPException(400, "穿搭中包含不存在的衣物")
        db.add(
            OutfitItem(
                outfit_id=outfit.id,
                item_id=row.item_id,
                role=row.role or "",
                x=row.x,
                y=row.y,
                scale=row.scale,
                rotation=row.rotation,
                z_index=row.z_index,
            )
        )
    db.flush()


def _sync_products(
    db: Session, user: User, outfit: Outfit, item_ids: list[int]
) -> None:
    for old in list(outfit.products):
        db.delete(old)
    db.flush()
    seen: set[int] = set()
    for item_id in item_ids:
        if item_id in seen:
            continue
        seen.add(item_id)
        item = db.get(Item, item_id)
        if not item or item.user_id != user.id:
            raise HTTPException(400, "使用品項中包含不存在的項目")
        db.add(OutfitProduct(outfit_id=outfit.id, item_id=item_id))
    db.flush()


def _sorted_items(outfit: Outfit) -> list[OutfitItem]:
    return sorted(outfit.items, key=lambda oi: (oi.z_index, oi.id))


@router.get("", response_model=list[OutfitOut])
def list_outfits(
    from_date: str | None = Query(None, alias="from"),
    to_date: str | None = Query(None, alias="to"),
    status: str | None = None,
    kind: str | None = None,
    source: str | None = None,
    limit: int = Query(100, ge=1, le=2000),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = _base_query(db, user)
    if from_date:
        query = query.filter(Outfit.date >= _day(from_date))
    if to_date:
        query = query.filter(Outfit.date <= _day(to_date))
    if status:
        query = query.filter(Outfit.status == status)
    if kind in KINDS:
        query = query.filter(Outfit.kind == kind)
    if source in SOURCES:
        query = query.filter(Outfit.source == source)
    rows = (
        query.order_by(Outfit.date.desc(), Outfit.id.desc())
        .limit(limit)
        .all()
    )
    return [_to_out(o, user) for o in rows]


@router.get("/today", response_model=OutfitTodayOut)
def today_outfit(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = _today()
    outfit = (
        _base_query(db, user)
        .filter(Outfit.date == today)
        .order_by(Outfit.id.desc())
        .first()
    )
    pending = (
        _base_query(db, user)
        .filter(Outfit.status == "scheduled", Outfit.date <= today)
        .order_by(Outfit.date.asc())
        .all()
    )
    return OutfitTodayOut(
        date=today,
        outfit=_to_out(outfit, user) if outfit else None,
        pending=[_to_out(o, user) for o in pending],
    )


@router.get("/pending", response_model=list[OutfitOut])
def pending_outfits(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    today = _today()
    rows = (
        _base_query(db, user)
        .filter(Outfit.status == "scheduled", Outfit.date <= today)
        .order_by(Outfit.date.asc())
        .all()
    )
    return [_to_out(o, user) for o in rows]


@router.get("/calendar", response_model=list[OutfitCalendarDay])
def outfit_calendar(
    year: int = Query(..., ge=2000, le=2100),
    month: int = Query(..., ge=1, le=12),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    start = date(year, month, 1)
    end = date(year, month, monthrange(year, month)[1])
    rows = (
        _base_query(db, user)
        .filter(
            Outfit.date >= start.isoformat(),
            Outfit.date <= end.isoformat(),
            or_(
                Outfit.kind == "record",
                and_(
                    Outfit.kind == "post",
                    Outfit.source == "record",
                ),
            ),
        )
        .order_by(Outfit.date.asc())
        .all()
    )
    days: dict[str, OutfitCalendarDay] = {}
    record_dates = {row.date for row in rows if row.kind == "record"}
    for outfit in rows:
        if (
            outfit.kind == "post"
            and outfit.source == "record"
            and outfit.date in record_dates
        ):
            continue
        day = days.get(outfit.date)
        if not day:
            day = OutfitCalendarDay(date=outfit.date, count=0)
            days[outfit.date] = day
        day.count += 1
        day.outfit_ids.append(outfit.id)
        day.statuses.append(outfit.status)
    return [days[k] for k in sorted(days)]


def _record_post(
    db: Session,
    user: User,
    record: Outfit,
    publish: bool,
    topics_override: list[str] | None = None,
    tags_override: list[str] | None = None,
) -> Outfit | None:
    media = [
        value
        for value in (record.photo_path, record.makeup_photo_path)
        if value
    ]
    derived_topics: list[str] = []
    if record.photo_path:
        derived_topics.append("outfit")
    if record.makeup_photo_path:
        derived_topics.append("makeup")

    post: Outfit | None = None
    if record.post_id:
        post = (
            db.query(Outfit)
            .filter(
                Outfit.id == record.post_id,
                Outfit.user_id == user.id,
                Outfit.kind == "post",
            )
            .first()
        )
        if post is None:
            record.post_id = None
    if post is None and not publish:
        return None
    if not media:
        return post
    topics = _topics(topics_override) if topics_override else []
    if not topics:
        topics = _topics(post.topics) if post else []
    if not topics:
        topics = derived_topics
    tags = _tags(tags_override) if tags_override else []
    if not tags and post:
        tags = _tags(post.tags)
    if post is None:
        post = Outfit(
            user_id=user.id,
            date=record.date,
            title="",
            notes="",
            kind="post",
            source="record",
            audience="unisex",
            status="worn",
            styles=[],
            body_types=[],
            makeup_looks=[],
            weather={},
            canvas_data={},
            layout_mode="list",
        )
        db.add(post)
        db.flush()
        record.post_id = post.id

    post.date = record.date
    post.topics = topics
    post.content_types = topics + tags
    post.media = media
    post.layout_id = "2A" if len(media) > 1 else "1A"
    post.photo_path = record.photo_path
    post.makeup_photo_path = record.makeup_photo_path
    post.cover_path = None
    post.visibility = record.visibility
    post.makeup_visibility = record.makeup_visibility
    post.kind = "post"
    post.source = "record"
    post.status = "worn" if record.date <= _today() else "scheduled"
    post.tags = tags
    post.styles = list(record.styles or [])
    post.occasions = list(record.occasions or [])
    post.seasons = list(record.seasons or [])
    post.weather_tags = list(record.weather_tags or [])
    post.temp_c = record.temp_c
    post.weather_confirmed = record.weather_confirmed
    record_items = (
        db.query(OutfitItem)
        .filter(OutfitItem.outfit_id == record.id)
        .all()
    )
    record_products = (
        db.query(OutfitProduct)
        .filter(OutfitProduct.outfit_id == record.id)
        .all()
    )
    _sync_items(
        db,
        user,
        post,
        [
            OutfitItemIn(
                item_id=row.item_id,
                role=row.role,
                x=row.x,
                y=row.y,
                scale=row.scale,
                rotation=row.rotation,
                z_index=row.z_index,
            )
            for row in record_items
        ],
    )
    _sync_products(
        db,
        user,
        post,
        [row.item_id for row in record_products],
    )
    return post


@router.get("/record/{day}", response_model=OutfitOut | None)
def get_record(
    day: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    value = _day(day)
    record = (
        db.query(Outfit)
        .options(
            joinedload(Outfit.owner),
            joinedload(Outfit.items).joinedload(OutfitItem.item),
            joinedload(Outfit.products).joinedload(OutfitProduct.item),
        )
        .filter(
            Outfit.user_id == user.id,
            Outfit.kind == "record",
            Outfit.date == value,
        )
        .first()
    )
    return _to_out(record, user) if record else None


@router.put("/record/{day}", response_model=RecordSaveOut)
def save_record(
    day: str,
    data: RecordSaveIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    value = _day(day)
    if data.visibility not in VISIBILITIES:
        raise HTTPException(400, "隱私設定不正確")
    if data.makeup_visibility not in VISIBILITIES:
        raise HTTPException(400, "隱私設定不正確")
    if data.publish and not (data.photo_path or data.makeup_photo_path):
        raise HTTPException(400, "請先加照片才能同時發佈")

    record = (
        db.query(Outfit)
        .filter(
            Outfit.user_id == user.id,
            Outfit.kind == "record",
            Outfit.date == value,
        )
        .first()
    )
    if record is None:
        record = Outfit(
            user_id=user.id,
            date=value,
            title="",
            notes="",
            kind="record",
            source="record",
            audience="unisex",
            status="draft",
            styles=[],
            body_types=[],
            makeup_looks=[],
            weather={},
            canvas_data={},
            layout_mode="list",
        )
        db.add(record)

    for key in ("photo_path", "makeup_photo_path"):
        new_path = _clean_photo(getattr(data, key))
        old_path = getattr(record, key)
        if old_path and old_path != new_path:
            _delete_photo(old_path)
        setattr(record, key, new_path)

    record.is_hidden = bool(data.is_hidden)
    record.visibility = data.visibility
    record.makeup_visibility = data.makeup_visibility
    styles: list[str] = []
    for value in data.styles or []:
        name = str(value).strip()
        if name and name not in styles:
            styles.append(name)
    record.styles = styles[:10]
    record.occasions = _clean_list(data.occasions, 10)
    record.seasons = _clean_list(data.seasons, 5)
    record.weather_tags = _clean_list(data.weather_tags, 10)
    record.occasion = (data.occasion or "").strip()
    record.season = (data.season or "").strip()
    record.weather_tag = (data.weather_tag or "").strip()
    record.temp_c = (
        float(data.temp_c) if data.temp_c is not None else None
    )
    record.weather_confirmed = bool(data.weather_confirmed)
    record.status = "worn" if value <= _today() else "scheduled"
    db.flush()
    _sync_items(db, user, record, data.items or [])
    _sync_products(db, user, record, data.product_ids or [])
    db.flush()

    if record.post_id is None:
        legacy_post = (
            db.query(Outfit)
            .filter(
                Outfit.user_id == user.id,
                Outfit.kind == "post",
                Outfit.source == "record",
                Outfit.date == value,
            )
            .order_by(Outfit.id.desc())
            .first()
        )
        if legacy_post is not None:
            record.post_id = legacy_post.id

    post = _record_post(
        db,
        user,
        record,
        data.publish or record.post_id is not None,
        data.topics,
        data.tags,
    )
    db.commit()
    record = _owned(db, user, record.id)
    return RecordSaveOut(
        record=_to_out(record, user),
        post=_to_out(_owned(db, user, post.id), user) if post else None,
    )


@router.post("/record/{day}/apply-products", response_model=OutfitOut)
def apply_record_products(
    day: str,
    data: ProductMergeIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    value = _day(day)
    record = ensure_record(db, user, value)
    merge_record_products(db, user, record, data.product_ids)
    db.commit()
    return _to_out(_owned(db, user, record.id), user)


@router.post("/record/{day}/publish", response_model=OutfitOut)
def publish_record(
    day: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    value = _day(day)
    record = (
        db.query(Outfit)
        .filter(
            Outfit.user_id == user.id,
            Outfit.kind == "record",
            Outfit.date == value,
        )
        .first()
    )
    if record is None or not (record.photo_path or record.makeup_photo_path):
        raise HTTPException(400, "這天還沒有照片可以分享")
    post = _record_post(db, user, record, True)
    if post is None:
        raise HTTPException(400, "無法建立貼文")
    db.commit()
    return _to_out(_owned(db, user, post.id), user)


@router.post("", response_model=OutfitOut)
def create_outfit(
    data: OutfitCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    day = _day(data.date) if data.date else _today()
    visibility = data.visibility if data.visibility in VISIBILITIES else "public"
    makeup_visibility = (
        data.makeup_visibility
        if data.makeup_visibility in VISIBILITIES
        else "public"
    )
    status = "scheduled" if day > _today() else "draft"
    kind = data.kind if data.kind in KINDS else "post"
    source = data.source if data.source in SOURCES else "post"
    if kind == "record":
        source = "record"
    raw_types = _clean_values(data.content_types, CONTENT_TYPES)
    topics = _topics(data.topics)
    if not topics:
        topics = _derive_topics(raw_types)
    tags = clean_ids(data.tags, TAG_IDS)
    if not tags:
        tags = _derive_tags(raw_types)
        tags = clean_ids(tags, TAG_IDS)
    if len(topics) > 2:
        raise HTTPException(400, "主題最多選 2 個")
    content_types = list(dict.fromkeys(topics + tags)) or raw_types or ["outfit"]

    photo_path = _clean_photo(data.photo_path)
    makeup_photo_path = _clean_photo(data.makeup_photo_path)
    media = _media(data.media)
    if media and not photo_path:
        photo_path = media[0]
    if not media:
        media = [
            value for value in (photo_path, makeup_photo_path) if value
        ]
    layout_id = _layout_for(data.layout_id, len(media))
    cover_path = _clean_photo(data.cover_url)
    if not cover_path and data.video_url:
        cover_path = photo_path
    styles = clean_ids(data.styles, STYLE_IDS, 8)
    occasions = clean_ids(
        data.occasions or ([data.occasion] if data.occasion else []),
        OCCASION_IDS,
        8,
    )
    audiences = clean_ids(
        data.audiences or ([data.audience] if data.audience else []),
        AUDIENCE_IDS,
        3,
    )
    legacy_occasion = (data.occasion or "").strip()
    outfit = Outfit(
        user_id=user.id,
        title=data.title.strip(),
        date=day,
        notes=data.notes,
        occasion=occasions[0] if occasions else legacy_occasion,
        audience=audiences[0] if audiences else "unisex",
        content_types=_content_types(content_types),
        styles=styles,
        level=data.level if data.level in {"beginner", "advanced"} else "beginner",
        body_types=clean_ids(data.body_types, BODY_IDS),
        makeup_looks=_clean_values(data.makeup_looks, MAKEUP_LOOKS),
        occasions=occasions,
        audiences=audiences,
        skin_types=clean_ids(data.skin_types, SKIN_IDS),
        hair_lengths=clean_ids(data.hair_lengths, HAIR_LENGTH_IDS),
        accessory_kinds=clean_ids(
            data.accessory_kinds, ACCESSORY_KIND_IDS
        ),
        video_url=(data.video_url or "").strip() or None,
        visibility=visibility,
        makeup_visibility=makeup_visibility,
        photo_path=photo_path,
        makeup_photo_path=makeup_photo_path,
        status=status,
        layout_mode=data.layout_mode or "list",
        topics=topics,
        tags=tags,
        layout_id=layout_id,
        media=media,
        cover_path=cover_path,
        kind=kind,
        source=source,
        is_hidden=bool(data.is_hidden),
        weather=data.weather or {},
        canvas_data=data.canvas_data or {},
    )
    db.add(outfit)
    db.flush()
    _sync_items(db, user, outfit, data.items)
    _sync_products(db, user, outfit, data.product_ids)
    _record_wear_sample(
        db,
        user,
        outfit,
        _weather_for_sample(db, user, day, data.weather or {}),
    )
    db.commit()
    return _to_out(_owned(db, user, outfit.id), user)


def _candidate_items(db: Session, user: User) -> list[Item]:
    return (
        db.query(Item)
        .filter(
            Item.user_id == user.id,
            Item.item_type.in_(("clothes", "accessories")),
        )
        .all()
    )


def _apply_user_thermal(db: Session, user: User, weather: dict) -> dict:
    offset, enabled = _thermal_values(db, user)
    return apply_thermal(weather, offset, enabled)


def _thermal_values(db: Session, user: User) -> tuple[float, bool]:
    row = (
        db.query(ThermalProfile)
        .filter(ThermalProfile.user_id == user.id)
        .first()
    )
    samples = (
        db.query(WearSample)
        .filter(WearSample.user_id == user.id)
        .order_by(WearSample.date.desc(), WearSample.id.desc())
        .limit(60)
        .all()
    )
    sample_count = (
        db.query(WearSample).filter(WearSample.user_id == user.id).count()
    )
    learned = learned_offset(samples)
    manual = float(row.offset_c or 0) if row else 0.0
    enabled = bool(row.enabled) if row else True
    learn_enabled = bool(row.learn_from_history) if row else True
    effective = combined_offset(manual, learned, learn_enabled, sample_count)
    return effective, enabled


def _save_weather_snapshot(
    db: Session,
    user: User,
    weather: dict,
    lat: float,
    lon: float,
    city: str | None,
) -> None:
    row = (
        db.query(WeatherSnapshot)
        .filter(WeatherSnapshot.user_id == user.id)
        .first()
    )
    if not row:
        row = WeatherSnapshot(user_id=user.id)
        db.add(row)
    row.date = _today()
    row.lat = float(lat or 0)
    row.lon = float(lon or 0)
    row.city = (
        city
        or ((weather.get("location") or {}).get("name"))
        or "目前位置"
    )
    row.weather = weather
    db.commit()


def _weather_for_sample(
    db: Session,
    user: User,
    day: str,
    data_weather: dict | None,
) -> dict | None:
    if data_weather:
        current = data_weather.get("current") or data_weather
        if current.get("temp_c") is not None or current.get("feels_like_c") is not None:
            return data_weather
    snapshot = (
        db.query(WeatherSnapshot)
        .filter(WeatherSnapshot.user_id == user.id)
        .first()
    )
    if snapshot and snapshot.date == day and snapshot.weather:
        return snapshot.weather
    # 已經看過一次天氣、有位置時，記錄「今天」的穿搭會自動抓目前天氣。
    if day == _today() and snapshot and (snapshot.lat or snapshot.lon):
        try:
            weather = asyncio.run(
                fetch_weather(snapshot.lat, snapshot.lon, snapshot.city)
            )
            snapshot.date = day
            snapshot.weather = weather
            db.flush()
            return weather
        except Exception:
            return None
    return None


def _record_wear_sample(
    db: Session,
    user: User,
    outfit: Outfit,
    weather: dict | None,
) -> None:
    if not weather:
        return
    current = weather.get("current") or weather
    feels = current.get("feels_like_c")
    if feels is None:
        feels = current.get("temp_c")
    try:
        feels_like = float(feels or 0)
        temp = float(current.get("temp_c") or feels_like)
    except (TypeError, ValueError):
        return
    rows = (
        db.query(OutfitItem)
        .options(joinedload(OutfitItem.item))
        .filter(OutfitItem.outfit_id == outfit.id)
        .all()
    )
    items = [row.item for row in rows if row.item]
    warmth = outfit_warmth(items)
    sample = (
        db.query(WearSample)
        .filter(WearSample.outfit_id == outfit.id)
        .first()
    )
    if warmth is None:
        if sample:
            db.delete(sample)
        return
    if not sample:
        sample = WearSample(user_id=user.id, outfit_id=outfit.id)
        db.add(sample)
    sample.date = outfit.date
    sample.temp_c = temp
    sample.feels_like_c = feels_like
    sample.rain_prob = int(current.get("rain_prob") or 0)
    sample.weather_text = str(current.get("text") or "")
    sample.warmth_level = warmth
    sample.implied_offset_c = implied_offset(feels_like, warmth)
    sample.item_count = len(items)
    sample.weather = weather


@router.get("/recommendations", response_model=WeatherRecommendOut)
async def weather_recommendations(
    lat: float = Query(0, ge=-90, le=90),
    lon: float = Query(0, ge=-180, le=180),
    city: str | None = None,
    manual: bool = False,
    temp_c: float | None = None,
    rain_prob: int | None = None,
    weather_text: str | None = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if manual and temp_c is not None:
        weather = manual_weather(
            temp_c,
            rain_prob or 0,
            weather_text or "多雲",
            city or "手動天氣",
        )
    else:
        weather = await fetch_weather(lat, lon, city)
    _save_weather_snapshot(db, user, weather, lat, lon, city)
    weather = _apply_user_thermal(db, user, weather)
    groups = recommendation_groups(_candidate_items(db, user), weather)
    return WeatherRecommendOut(
        weather=WeatherOut.model_validate(weather),
        groups=RecommendationGroupsOut(
            **{
                key: [item_to_out(item) for item in values]
                for key, values in groups.items()
            }
        ),
    )


@router.post("/auto-compose", response_model=AutoComposeOut)
async def weather_auto_compose(
    data: AutoComposeIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.manual and data.temp_c is not None:
        weather = manual_weather(
            data.temp_c,
            data.rain_prob or 0,
            data.weather_text or "多雲",
            data.city or "手動天氣",
        )
    else:
        weather = await fetch_weather(data.lat, data.lon, data.city)
    _save_weather_snapshot(
        db, user, weather, data.lat, data.lon, data.city
    )
    weather = _apply_user_thermal(db, user, weather)
    outfits = auto_compose(
        _candidate_items(db, user),
        weather,
        data.seed,
        data.locked_item_ids,
    )
    return AutoComposeOut(
        weather=WeatherOut.model_validate(weather),
        outfits=[
            AutoOutfitOut(
                occasion=row["occasion"],
                items=[item_to_out(item) for item in row["items"]],
                reasons=row["reasons"],
            )
            for row in outfits
        ],
    )


@router.get("/by-date/{day}", response_model=OutfitOut | None)
def outfit_by_date(
    day: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    value = _day(day)
    outfit = (
        _base_query(db, user)
        .filter(
            Outfit.date == value,
            or_(
                Outfit.kind == "record",
                and_(
                    Outfit.kind == "post",
                    Outfit.source == "record",
                ),
            ),
        )
        .order_by(Outfit.kind.desc(), Outfit.id.desc())
        .first()
    )
    return _to_out(outfit, user) if outfit else None


@router.get("/recent-details")
def recent_details(
    limit: int = Query(20, ge=1, le=60),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Outfit)
        .filter(Outfit.user_id == user.id, Outfit.kind == "post")
        .order_by(Outfit.date.desc(), Outfit.id.desc())
        .limit(30)
        .all()
    )
    fields = (
        ("style", "styles"),
        ("occasion", "occasions"),
        ("body", "body_types"),
        ("audience", "audiences"),
        ("level", "level"),
        ("tag", "tags"),
        ("skin", "skin_types"),
        ("hair_length", "hair_lengths"),
        ("accessory_kind", "accessory_kinds"),
    )
    result: list[dict] = []
    for row in rows:
        for group, field in fields:
            raw = getattr(row, field, None)
            values = [raw] if field == "level" and raw else (raw or [])
            for value in values:
                item = {"group": group, "value": str(value)}
                if value and item not in result:
                    result.append(item)
                    if len(result) >= limit:
                        return result
    return result


def _crop_out(row: MakeupCrop) -> MakeupCropOut:
    return MakeupCropOut(
        id=row.id,
        part=row.part,
        x=row.x,
        y=row.y,
        w=row.w,
        h=row.h,
        color_family=row.color_family,
    )


@router.get("/{outfit_id}/crops", response_model=list[MakeupCropOut])
def list_crops(
    outfit_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outfit = _owned(db, user, outfit_id)
    return [
        _crop_out(row)
        for row in sorted(outfit.crops, key=lambda item: item.part)
    ]


@router.put("/{outfit_id}/crops", response_model=list[MakeupCropOut])
def save_crops(
    outfit_id: int,
    data: MakeupCropsIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outfit = _owned(db, user, outfit_id)
    if not outfit.makeup_photo_path:
        raise HTTPException(400, "這天還沒有妝容照片可以框選")
    cleaned: dict[str, dict] = {}
    for row in data.crops:
        part = (row.part or "").strip()
        if part not in MAKEUP_PARTS:
            raise HTTPException(400, "框選部位不正確")
        x = min(max(float(row.x), 0.0), 1.0)
        y = min(max(float(row.y), 0.0), 1.0)
        w = min(max(float(row.w), 0.02), 1.0 - x)
        h = min(max(float(row.h), 0.02), 1.0 - y)
        color = (row.color_family or "").strip()
        if color not in COLOR_FAMILIES:
            color = ""
        cleaned[part] = {
            "part": part,
            "x": x,
            "y": y,
            "w": w,
            "h": h,
            "color_family": color,
        }
    for old in list(outfit.crops):
        db.delete(old)
    db.flush()
    created: list[MakeupCrop] = []
    for row in cleaned.values():
        crop = MakeupCrop(outfit_id=outfit.id, **row)
        db.add(crop)
        created.append(crop)
    db.commit()
    return [_crop_out(row) for row in created]


@router.get("/{outfit_id}", response_model=OutfitOut)
def get_outfit(
    outfit_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _to_out(_visible(db, user, outfit_id), user)


@router.post("/{outfit_id}/like", response_model=LikeOut)
def like_outfit(
    outfit_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outfit = _visible(db, user, outfit_id)
    existing = (
        db.query(Like)
        .filter(Like.user_id == user.id, Like.outfit_id == outfit.id)
        .first()
    )
    if not existing:
        db.add(Like(user_id=user.id, outfit_id=outfit.id))
        db.commit()
    count = db.query(Like).filter(Like.outfit_id == outfit.id).count()
    return LikeOut(liked=True, like_count=count)


@router.delete("/{outfit_id}/like", response_model=LikeOut)
def unlike_outfit(
    outfit_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outfit = _visible(db, user, outfit_id)
    db.query(Like).filter(
        Like.user_id == user.id, Like.outfit_id == outfit.id
    ).delete(synchronize_session=False)
    db.commit()
    count = db.query(Like).filter(Like.outfit_id == outfit.id).count()
    return LikeOut(liked=False, like_count=count)


@router.get("/{outfit_id}/comments", response_model=list[CommentOut])
def list_comments(
    outfit_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outfit = _visible(db, user, outfit_id)
    return (
        db.query(Comment)
        .options(joinedload(Comment.user))
        .filter(Comment.outfit_id == outfit.id)
        .order_by(Comment.created_at.asc())
        .all()
    )


@router.post("/{outfit_id}/comments", response_model=CommentOut)
def create_comment(
    outfit_id: int,
    data: CommentIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outfit = _visible(db, user, outfit_id)
    body = data.body.strip()
    if not body:
        raise HTTPException(400, "留言不能是空的")
    comment = Comment(
        user_id=user.id, outfit_id=outfit.id, body=body
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment


@router.get("/{outfit_id}/share-image")
def share_image(
    outfit_id: int,
    format: str = "feed",
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if format not in ("story", "feed", "fb"):
        raise HTTPException(400, "不支援的分享尺寸")
    if user.is_guest:
        raise HTTPException(403, "訪客模式不支援產生分享圖，請註冊帳號")
    outfit = _visible(db, user, outfit_id)
    try:
        path = generate_share_image(
            outfit, format, can_view_makeup(db, outfit, user)
        )
    except Exception:
        raise HTTPException(500, "分享圖片產生失敗")
    return {
        "url": f"/files/shares/{path.name}",
        "format": format,
        "width": 1080 if format != "fb" else 1200,
        "height": 1920 if format == "story" else 1350 if format == "feed" else 630,
    }


@router.get("/{outfit_id}/share-text")
def get_share_text(
    outfit_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outfit = _visible(db, user, outfit_id)
    if user.is_guest:
        raise HTTPException(403, "訪客模式不支援分享連結，請註冊帳號")
    return {"text": share_text(outfit)}


@router.patch("/{outfit_id}", response_model=OutfitOut)
def update_outfit(
    outfit_id: int,
    data: OutfitUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outfit = _owned(db, user, outfit_id)
    payload = data.model_dump(exclude_unset=True)
    items = payload.pop("items", None)
    product_ids = payload.pop("product_ids", None)

    if "date" in payload and payload["date"]:
        payload["date"] = _day(payload["date"])
        if outfit.status != "worn":
            outfit.status = (
                "scheduled" if payload["date"] > _today() else "draft"
            )
    for key in ("visibility", "makeup_visibility"):
        if key in payload and payload[key] not in VISIBILITIES:
            raise HTTPException(400, "隱私設定不正確")
    if "audience" in payload and payload["audience"] not in AUDIENCES:
        raise HTTPException(400, "適合對象不正確")
    if "audiences" in payload:
        payload["audiences"] = clean_ids(payload["audiences"], AUDIENCE_IDS)
        payload["audience"] = (
            payload["audiences"][0] if payload["audiences"] else "unisex"
        )
    if "content_types" in payload:
        payload["content_types"] = _content_types(payload["content_types"])
        if "topics" not in payload:
            payload["topics"] = _derive_topics(payload["content_types"]) or _topics(
                outfit.topics
            )
        if "tags" not in payload:
            payload["tags"] = _derive_tags(payload["content_types"])
    if "topics" in payload:
        payload["topics"] = _topics(payload["topics"])
    if "tags" in payload:
        payload["tags"] = clean_ids(payload["tags"], TAG_IDS)
    if "topics" in payload or "tags" in payload:
        if "content_types" not in payload:
            current_topics = payload.get("topics", _topics(outfit.topics))
            current_tags = payload.get("tags", clean_ids(outfit.tags, TAG_IDS))
            payload["content_types"] = current_topics + current_tags or ["outfit"]
    if "occasions" in payload:
        payload["occasions"] = clean_ids(payload["occasions"], OCCASION_IDS)
        payload["occasion"] = (
            payload["occasions"][0] if payload["occasions"] else ""
        )
    if "kind" in payload:
        if payload["kind"] not in KINDS:
            raise HTTPException(400, "貼文類型不正確")
    if "source" in payload:
        if payload["source"] not in SOURCES:
            raise HTTPException(400, "來源類型不正確")
    if "is_hidden" in payload:
        payload["is_hidden"] = bool(payload["is_hidden"])
    if "media" in payload:
        payload["media"] = _media(payload["media"])
        payload["layout_id"] = _layout_for(
            payload.get("layout_id"), len(payload["media"])
        )
    elif "layout_id" in payload:
        payload["layout_id"] = _layout_for(
            payload["layout_id"], len(outfit.media or [])
        )
    if "cover_url" in payload:
        payload["cover_path"] = _clean_photo(payload.pop("cover_url"))
    for field, allowed in (
        ("styles", STYLE_IDS),
        ("body_types", BODY_IDS),
        ("makeup_looks", MAKEUP_LOOKS),
        ("skin_types", SKIN_IDS),
        ("hair_lengths", HAIR_LENGTH_IDS),
        ("accessory_kinds", ACCESSORY_KIND_IDS),
    ):
        if field in payload:
            payload[field] = clean_ids(payload[field], allowed)
    if "level" in payload and payload["level"] not in {"beginner", "advanced"}:
        raise HTTPException(400, "程度設定不正確")
    if "video_url" in payload:
        payload["video_url"] = (payload["video_url"] or "").strip() or None

    for key in ("photo_path", "makeup_photo_path"):
        if key in payload:
            new_path = _clean_photo(payload[key])
            old_path = getattr(outfit, key)
            if old_path and old_path != new_path:
                _delete_photo(old_path)
            payload[key] = new_path

    for field, value in payload.items():
        setattr(outfit, field, value)
    if items is not None:
        _sync_items(db, user, outfit, data.items or [])
    if product_ids is not None:
        _sync_products(db, user, outfit, data.product_ids or [])
    _record_wear_sample(
        db,
        user,
        outfit,
        _weather_for_sample(
            db,
            user,
            outfit.date,
            data.weather if "weather" in payload else None,
        ),
    )
    db.commit()
    return _to_out(_owned(db, user, outfit.id), user)


@router.delete("/{outfit_id}")
def delete_outfit(
    outfit_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outfit = _owned(db, user, outfit_id)
    _delete_photo(outfit.photo_path)
    _delete_photo(outfit.makeup_photo_path)
    db.query(WearLog).filter(WearLog.outfit_id == outfit.id).update(
        {"outfit_id": None}, synchronize_session=False
    )
    db.query(WearSample).filter(WearSample.outfit_id == outfit.id).delete(
        synchronize_session=False
    )
    db.query(InspirationItem).filter(
        InspirationItem.feed_post_id == outfit.id,
        InspirationItem.status != "detached",
    ).update({"status": "source_deleted"}, synchronize_session=False)
    db.delete(outfit)
    db.commit()
    return {"ok": True}


@router.post("/{outfit_id}/wear", response_model=OutfitWearOut)
def wear_outfit(
    outfit_id: int,
    data: OutfitWearIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outfit = _owned(db, user, outfit_id)
    item_ids = list(dict.fromkeys(row.item_id for row in outfit.items))
    if not item_ids:
        raise HTTPException(400, "這天還沒有可累計的衣物")
    worn_on = _day(data.worn_on) if data.worn_on else (outfit.date or _today())
    if worn_on > _today():
        raise HTTPException(400, "還沒到這一天，不能先累計穿著次數")

    counted: list[int] = []
    skipped: list[int] = []
    for item_id in item_ids:
        exists = (
            db.query(WearLog)
            .filter(
                WearLog.user_id == user.id,
                WearLog.item_id == item_id,
                WearLog.worn_on == worn_on,
            )
            .first()
        )
        if exists:
            skipped.append(item_id)
            continue
        db.add(
            WearLog(
                user_id=user.id,
                outfit_id=outfit.id,
                item_id=item_id,
                worn_on=worn_on,
                source="outfit",
            )
        )
        item = db.get(Item, item_id)
        if item:
            item.wear_count = (item.wear_count or 0) + 1
            item.last_worn_on = worn_on
        counted.append(item_id)

    outfit.status = "worn"
    outfit.date = worn_on
    outfit_pk = outfit.id
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        # 連點或兩個請求同時送出時，其中一個會撞到每日唯一 log。
        # 這種情況視為「今天已經計過」，不要讓使用者看到連線／500 錯誤。
        if "wear_logs" not in str(exc):
            raise
        return OutfitWearOut(
            outfit=_to_out(_owned(db, user, outfit_pk), user),
            counted_items=[],
            skipped_already_counted=item_ids,
        )
    return OutfitWearOut(
        outfit=_to_out(_owned(db, user, outfit.id), user),
        counted_items=counted,
        skipped_already_counted=skipped,
    )


@router.delete("/{outfit_id}/wear", response_model=OutfitOut)
def undo_wear(
    outfit_id: int,
    worn_on: str | None = Query(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    outfit = _owned(db, user, outfit_id)
    target = _day(worn_on) if worn_on else (outfit.date or _today())
    logs = (
        db.query(WearLog)
        .filter(
            WearLog.user_id == user.id,
            WearLog.outfit_id == outfit.id,
            WearLog.worn_on == target,
        )
        .all()
    )
    for log in logs:
        item = db.get(Item, log.item_id)
        if item:
            item.wear_count = max(0, (item.wear_count or 0) - 1)
            latest = (
                db.query(WearLog)
                .filter(
                    WearLog.user_id == user.id,
                    WearLog.item_id == log.item_id,
                    WearLog.id != log.id,
                )
                .order_by(WearLog.worn_on.desc())
                .first()
            )
            item.last_worn_on = latest.worn_on if latest else ""
        db.delete(log)
    outfit.status = "scheduled" if outfit.date > _today() else "draft"
    db.commit()
    return _to_out(_owned(db, user, outfit.id), user)
