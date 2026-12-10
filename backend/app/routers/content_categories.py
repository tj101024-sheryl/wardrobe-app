import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import and_, or_
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..database import get_db
from ..models import ContentCategory, Outfit, User, UserPreference
from ..schemas import (
    ContentCategoryIn,
    ContentCategoryOut,
    ContentCategoryReorderIn,
    ContentCategoryUpdate,
)

router = APIRouter(prefix="/content-categories", tags=["content-categories"])

KINDS = {"style", "occasion", "season", "weather", "custom"}

# 固定 key：天氣內建項目改名後仍能正確自動帶入，歷史紀錄也不會失聯。
DEFAULT_CATEGORIES = {
    "style": [
        ("style:minimal", "簡約"),
        ("style:japanese", "日系"),
        ("style:korean", "韓系"),
        ("style:western", "歐美"),
        ("style:street", "街頭"),
        ("style:individual", "個性"),
        ("style:sweet", "甜美"),
        ("style:sport", "運動"),
        ("style:casual", "休閒"),
        ("style:natural", "自然"),
        ("style:formal", "正式"),
    ],
    "occasion": [
        ("occasion:daily", "日常"),
        ("occasion:work", "上班"),
        ("occasion:date", "約會"),
        ("occasion:travel", "旅行"),
        ("occasion:interview", "面試"),
        ("occasion:formal", "正式"),
        ("occasion:party", "派對"),
        ("occasion:sport", "運動"),
        ("occasion:home", "居家"),
        ("occasion:gathering", "聚會"),
    ],
    "season": [
        ("season:spring", "春"),
        ("season:summer", "夏"),
        ("season:autumn", "秋"),
        ("season:winter", "冬"),
        ("season:all", "四季"),
    ],
    "weather": [
        ("weather:clear", "晴"),
        ("weather:cloudy", "陰"),
        ("weather:rain", "雨"),
        ("weather:cold", "冷"),
        ("weather:hot", "熱"),
        ("weather:windy", "風大"),
    ],
    "custom": [
        ("custom:fragrance", "香氛"),
        ("custom:home", "居家"),
        ("custom:secondhand", "二手"),
    ],
}
SYSTEM_WEATHER_KEYS = {
    key for key, _ in DEFAULT_CATEGORIES["weather"]
}
LEGACY_STYLE_VALUES = {
    "style:japanese": {"japanese"},
    "style:korean": {"korean"},
    "style:western": {"western"},
    "style:natural": {"natural"},
    "style:individual": {"special"},
    "style:street": {"street"},
    "style:minimal": {"minimal"},
    "style:sweet": {"sweet"},
    "style:sport": {"sporty", "sport"},
    "style:casual": {"casual"},
}


def _seed(db: Session, user: User) -> None:
    if user.content_categories_seeded and user.content_categories_seeded_v2:
        return
    existing = {
        (row.kind, row.key or row.name)
        for row in db.query(ContentCategory)
        .filter(ContentCategory.user_id == user.id)
        .all()
    }
    for kind, entries in DEFAULT_CATEGORIES.items():
        for index, (key, name) in enumerate(entries):
            if (kind, key) in existing or (kind, name) in existing:
                continue
            db.add(
                ContentCategory(
                    user_id=user.id,
                    kind=kind,
                    key=key,
                    name=name,
                    is_system=kind == "weather",
                    position=index,
                )
            )
    user.content_categories_seeded = True
    user.content_categories_seeded_v2 = True
    db.commit()


def _preference(db: Session, user: User) -> UserPreference | None:
    return (
        db.query(UserPreference)
        .filter(UserPreference.user_id == user.id)
        .first()
    )


def _values(row: Outfit, kind: str, category: ContentCategory) -> bool:
    if kind not in {"style", "occasion", "season", "weather"}:
        return False
    key = row.__dict__.get(f"{kind}s") or []
    if kind == "weather":
        key = row.weather_tags or []
    record_values = {str(value) for value in key}
    legacy = {
        "style": row.styles or [],
        "occasion": [row.occasion] if row.occasion else [],
        "season": [row.season] if row.season else [],
        "weather": [row.weather_tag] if row.weather_tag else [],
    }[kind]
    record_values.update(str(value) for value in legacy)
    aliases = {category.key, category.name}
    if kind == "style":
        aliases.update(LEGACY_STYLE_VALUES.get(category.key, set()))
    return bool(record_values & aliases)


def _used_days(
    db: Session, user: User, categories: list[ContentCategory]
) -> dict[int, int]:
    rows = (
        db.query(Outfit)
        .filter(
            Outfit.user_id == user.id,
            or_(
                Outfit.kind == "record",
                and_(Outfit.kind == "post", Outfit.source == "record"),
            ),
        )
        .all()
    )
    pref = _preference(db, user)
    cold_max = pref.cold_max_c if pref else 15
    hot_min = pref.hot_min_c if pref else 28
    by_date: dict[str, Outfit] = {}
    for row in rows:
        by_date[row.date] = row

    counts: dict[int, int] = {}
    for category in categories:
        count = 0
        for row in by_date.values():
            if category.kind == "weather" and category.key in {
                "weather:cold",
                "weather:hot",
            }:
                if row.temp_c is None:
                    matched = _values(row, "weather", category)
                elif category.key == "weather:cold":
                    matched = float(row.temp_c) <= cold_max
                else:
                    matched = float(row.temp_c) >= hot_min
            else:
                matched = _values(row, category.kind, category)
            if matched:
                count += 1
        counts[category.id] = count
    return counts


def _out(row: ContentCategory, used_days: int = 0) -> ContentCategoryOut:
    return ContentCategoryOut(
        id=row.id,
        kind=row.kind,
        key=row.key or row.name,
        name=row.name,
        is_system=bool(row.is_system),
        position=row.position,
        used_days=used_days,
    )


@router.get("", response_model=list[ContentCategoryOut])
def list_content_categories(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _seed(db, user)
    rows = (
        db.query(ContentCategory)
        .filter(ContentCategory.user_id == user.id)
        .order_by(
            ContentCategory.kind.asc(),
            ContentCategory.position.asc(),
            ContentCategory.id.asc(),
        )
        .all()
    )
    counts = _used_days(db, user, rows)
    return [_out(row, counts.get(row.id, 0)) for row in rows]


@router.post("", response_model=ContentCategoryOut)
def create_content_category(
    data: ContentCategoryIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _seed(db, user)
    name = data.name.strip()
    if not name:
        raise HTTPException(400, "分類名稱不能是空的")
    exists = (
        db.query(ContentCategory)
        .filter(
            ContentCategory.user_id == user.id,
            ContentCategory.kind == data.kind,
            ContentCategory.name == name,
        )
        .first()
    )
    if exists:
        raise HTTPException(400, "已經有這個分類")
    last = (
        db.query(ContentCategory)
        .filter(
            ContentCategory.user_id == user.id,
            ContentCategory.kind == data.kind,
        )
        .order_by(ContentCategory.position.desc())
        .first()
    )
    row = ContentCategory(
        user_id=user.id,
        kind=data.kind,
        key=f"c_{uuid.uuid4().hex[:10]}",
        name=name,
        is_system=False,
        position=(last.position + 1) if last else 0,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return _out(row, 0)


@router.patch("/{category_id}", response_model=ContentCategoryOut)
def update_content_category(
    category_id: int,
    data: ContentCategoryUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.get(ContentCategory, category_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "找不到分類")
    if data.name is not None:
        name = data.name.strip()
        if not name:
            raise HTTPException(400, "分類名稱不能是空的")
        duplicate = (
            db.query(ContentCategory)
            .filter(
                ContentCategory.user_id == user.id,
                ContentCategory.kind == row.kind,
                ContentCategory.name == name,
                ContentCategory.id != row.id,
            )
            .first()
        )
        if duplicate:
            raise HTTPException(400, "這個名稱已經有了")
        row.name = name
    if data.position is not None:
        row.position = data.position
    db.commit()
    db.refresh(row)
    return _out(row, 0)


@router.post("/reorder", response_model=list[ContentCategoryOut])
def reorder_content_categories(
    data: ContentCategoryReorderIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(ContentCategory)
        .filter(
            ContentCategory.user_id == user.id,
            ContentCategory.kind == data.kind,
        )
        .all()
    )
    by_id = {row.id: row for row in rows}
    if not set(data.ids).issubset(by_id.keys()):
        raise HTTPException(400, "排序清單包含不存在的分類")
    if any(by_id[cat_id].is_system for cat_id in data.ids):
        raise HTTPException(400, "系統內建項目不能排序")
    custom = [row for row in rows if not row.is_system]
    custom_by_id = {row.id: row for row in custom}
    ordered = [custom_by_id[cat_id] for cat_id in data.ids]
    if len(ordered) != len(custom):
        raise HTTPException(400, "排序清單必須包含這個群組的全部分類")
    for position, row in enumerate(ordered):
        row.position = position
    db.commit()
    counts = _used_days(db, user, rows)
    return [
        _out(row, counts.get(row.id, 0))
        for row in sorted(rows, key=lambda item: (item.position, item.id))
    ]


@router.delete("/{category_id}")
def delete_content_category(
    category_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    row = db.get(ContentCategory, category_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "找不到分類")
    if row.is_system:
        raise HTTPException(400, "系統內建的天氣項目不能刪除")
    db.delete(row)
    db.commit()
    return {"ok": True}
