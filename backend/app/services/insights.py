from __future__ import annotations

from collections import Counter, defaultdict
from datetime import date, datetime, time, timedelta

from sqlalchemy.orm import Session, joinedload

from ..color_utils import FAMILY_HEX, family_from_text
from ..models import Item, Outfit, OutfitProduct, User, WearLog

COLOR_LABELS = {
    "white": "白",
    "black": "黑",
    "gray": "灰",
    "beige": "米",
    "brown": "棕",
    "red": "紅",
    "pink": "粉",
    "orange": "橙",
    "yellow": "黃",
    "green": "綠",
    "blue": "藍",
    "purple": "紫",
    "metal": "金屬",
    "uncategorized": "未分類",
}

TYPE_LABELS = {
    "clothes": "衣服",
    "accessories": "配件",
    "makeup": "化妝品",
    "skincare": "保養品",
}

MAKEUP_LOOK_LABELS = {
    "natural": "自然",
    "refined": "精緻",
    "bold": "濃妝",
}

CLOTHES_GROUPS = {
    "top": ("上衣", {"top", "tee", "hoodie", "activewear-top", "sleepwear"}),
    "pants": ("褲子", {"pants", "long-pants", "shorts", "activewear", "activewear-pants"}),
    "skirt": ("裙子", {"skirt", "mini-skirt", "long-skirt"}),
    "dress": ("洋裝", {"dress"}),
    "outer": ("外套", {"outerwear", "windbreaker", "down-jacket", "light-outer"}),
    "underwear": ("內衣", {"underwear"}),
    "clothes-other": ("其他衣服", {"clothes-other", "other"}),
}

ACCESSORY_GROUPS = {
    "shoes": ("鞋子", {"shoes", "sneakers", "casual-shoes", "formal-shoes", "sandals"}),
    "bag": ("包包", {"bag", "backpack", "handbag", "crossbody", "travel-bag"}),
    "hat": ("帽子", {"hat", "cap", "bucket-hat"}),
    "accessory": ("飾品配件", {"accessory", "necklace", "earrings", "ring", "bracelet", "scarf", "gloves", "mask-acc", "acc-other"}),
}

MAKEUP_GROUPS = {
    "base": ("底妝", {"base", "foundation", "cushion", "concealer", "powder"}),
    "eye": ("眼妝", {"eye", "eyeshadow", "eyeliner", "mascara", "brow"}),
    "lip": ("唇妝", {"lip", "lipstick", "lip-glaze", "lip-gloss"}),
    "cheek": ("腮紅修容", {"cheek", "blush", "contour", "highlighter"}),
    "nail": ("美甲", {"nail", "nail-polish", "nail-gel", "nail-remover"}),
    "tool": ("美妝工具", {"makeup-tool", "brush", "puff", "lash-curler"}),
    "fragrance": ("香氛", {"fragrance", "perfume", "perfume-balm"}),
    "makeup-other": ("其他妝品", {"makeup-other", "lash"}),
}

SKINCARE_GROUPS = {
    "cleanser": ("清潔卸妝", {"cleanser", "makeup-remover", "face-wash", "scrub"}),
    "toner": ("水乳霜", {"toner-lotion", "toner", "lotion", "cream"}),
    "serum": ("精華眼霜", {"serum-eye", "serum", "eyecream", "ampoule"}),
    "mask": ("面膜", {"mask", "sheet-mask", "clay-mask", "sleeping-mask"}),
    "sunscreen": ("防曬", {"sunscreen", "face-sunscreen", "body-sunscreen"}),
    "body": ("身體護理", {"body-care", "body-wash", "body-lotion", "hand-cream"}),
    "hair": ("頭髮護理", {"hair-care", "shampoo", "hair-treatment"}),
    "skincare-other": ("其他保養", {"skincare-other"}),
}


def _match_group(category: str, groups: dict) -> tuple[str, str]:
    for key, (label, categories) in groups.items():
        if category in categories:
            return key, label
    return "other", "其他"


def group_of(item: Item) -> tuple[str, str]:
    category = item.category or ""
    if not category:
        return "uncategorized", "未分類"
    if item.item_type == "clothes":
        return _match_group(category, CLOTHES_GROUPS)
    if item.item_type == "accessories":
        return _match_group(category, ACCESSORY_GROUPS)
    if item.item_type == "makeup":
        return _match_group(category, MAKEUP_GROUPS)
    if item.item_type == "skincare":
        return _match_group(category, SKINCARE_GROUPS)
    return "other", "其他"


def color_of(item: Item) -> tuple[str, str, str]:
    family = item.color_family or family_from_text(item.color)
    if family:
        return (
            family,
            COLOR_LABELS.get(family, family),
            item.color_hex or FAMILY_HEX.get(family, "#D8D4CC"),
        )
    return "uncategorized", "未分類", "#D8D4CC"


def brand_of(item: Item) -> str | None:
    brand = (item.brand or "").strip()
    return brand or None


def _counts(
    counter: Counter,
    labels: dict[str, str] | None = None,
    hexes: dict[str, str] | None = None,
    limit: int = 10,
) -> list[dict]:
    rows = []
    for key, count in counter.most_common(limit):
        rows.append(
            {
                "key": key,
                "label": (labels or {}).get(key, key),
                "count": int(count),
                "hex": (hexes or {}).get(key),
            }
        )
    return rows


def _top(
    counter: Counter,
    labels: dict[str, str] | None = None,
    hexes: dict[str, str] | None = None,
) -> dict | None:
    if not counter:
        return None
    key, count = counter.most_common(1)[0]
    row = {
        "key": key,
        "label": (labels or {}).get(key, key),
        "count": int(count),
    }
    if hexes and key in hexes:
        row["hex"] = hexes[key]
    return row


def build_insights(
    db: Session,
    user: User,
    start: date,
    end: date,
) -> dict:
    start_dt = datetime.combine(start, time.min)
    end_dt = datetime.combine(end + timedelta(days=1), time.min)
    start_s = start.isoformat()
    end_s = end.isoformat()

    items = db.query(Item).filter(Item.user_id == user.id).all()
    by_id = {item.id: item for item in items}
    added = [
        item
        for item in items
        if item.created_at and start_dt <= item.created_at < end_dt
    ]

    outfits = (
        db.query(Outfit)
        .options(joinedload(Outfit.products).joinedload(OutfitProduct.item))
        .filter(
            Outfit.user_id == user.id,
            Outfit.date >= start_s,
            Outfit.date <= end_s,
        )
        .all()
    )
    logs = (
        db.query(WearLog)
        .filter(
            WearLog.user_id == user.id,
            WearLog.worn_on >= start_s,
            WearLog.worn_on <= end_s,
        )
        .all()
    )
    valid_logs = [log for log in logs if log.item_id in by_id]

    added_type: Counter = Counter()
    added_group: Counter = Counter()
    added_brand: Counter = Counter()
    added_color: Counter = Counter()
    added_style: Counter = Counter()
    added_season: Counter = Counter()
    unfilled_brand_count = 0
    group_labels: dict[str, str] = {}
    color_labels: dict[str, str] = {}
    color_hexes: dict[str, str] = {}

    for item in added:
        added_type[item.item_type or "other"] += 1
        if item.item_type in ("clothes", "accessories"):
            group_key, group_label = group_of(item)
            added_group[group_key] += 1
            group_labels[group_key] = group_label
        brand = brand_of(item)
        if brand:
            added_brand[brand] += 1
        else:
            unfilled_brand_count += 1
        color_key, color_label, color_hex = color_of(item)
        if color_key != "uncategorized":
            added_color[color_key] += 1
            color_labels[color_key] = color_label
            color_hexes[color_key] = color_hex
        if item.style:
            added_style[item.style] += 1
        if item.season:
            added_season[item.season] += 1

    worn_item: Counter = Counter()
    worn_group: Counter = Counter()
    worn_brand: Counter = Counter()
    worn_color: Counter = Counter()
    last_worn: dict[int, str] = {}
    for log in valid_logs:
        item = by_id[log.item_id]
        worn_item[item.id] += 1
        group_key, group_label = group_of(item)
        worn_group[group_key] += 1
        group_labels[group_key] = group_label
        brand = brand_of(item)
        if brand:
            worn_brand[brand] += 1
        color_key, color_label, color_hex = color_of(item)
        if color_key != "uncategorized":
            worn_color[color_key] += 1
            color_labels[color_key] = color_label
            color_hexes[color_key] = color_hex
        last_worn[item.id] = max(last_worn.get(item.id, ""), log.worn_on)

    top_items = []
    for item_id, count in worn_item.most_common(10):
        item = by_id.get(item_id)
        if item:
            top_items.append(
                {
                    "item": item,
                    "count": int(count),
                    "last_worn_on": last_worn.get(item_id, ""),
                }
            )

    # 化妝品／保養品：以有記錄的穿搭日期計算使用次數
    makeup_product: Counter = Counter()
    makeup_group: Counter = Counter()
    makeup_brand: Counter = Counter()
    makeup_color: Counter = Counter()
    makeup_look: Counter = Counter()
    makeup_days = set()
    for outfit in outfits:
        if not outfit.products:
            continue
        makeup_days.add(outfit.date)
        for row in outfit.products:
            item = row.item
            if not item:
                continue
            makeup_product[item.id] += 1
            group_key, group_label = group_of(item)
            makeup_group[group_key] += 1
            group_labels[group_key] = group_label
            brand = brand_of(item)
            if brand:
                makeup_brand[brand] += 1
            color_key, color_label, color_hex = color_of(item)
            if color_key != "uncategorized":
                makeup_color[color_key] += 1
                color_labels[color_key] = color_label
                color_hexes[color_key] = color_hex
        for look in outfit.makeup_looks or []:
            makeup_look[look] += 1

    top_products = []
    for item_id, count in makeup_product.most_common(10):
        item = by_id.get(item_id)
        if item:
            top_products.append({"item": item, "count": int(count)})

    # 月份趨勢
    timeline = []
    cursor = date(start.year, start.month, 1)
    added_month = Counter(
        item.created_at.strftime("%Y-%m")
        for item in added
        if item.created_at
    )
    worn_month = Counter(log.worn_on[:7] for log in valid_logs)
    while cursor <= end:
        key = cursor.strftime("%Y-%m")
        timeline.append(
            {
                "month": key,
                "added": int(added_month.get(key, 0)),
                "worn": int(worn_month.get(key, 0)),
            }
        )
        cursor = (
            date(cursor.year + 1, 1, 1)
            if cursor.month == 12
            else date(cursor.year, cursor.month + 1, 1)
        )

    owned = [
        item
        for item in items
        if item.item_type in ("clothes", "accessories")
    ]
    worn_item_ids = set(worn_item)
    utilization = (
        round(len([item for item in owned if item.id in worn_item_ids]) / len(owned), 3)
        if owned
        else 0
    )

    never_worn = [
        item
        for item in added
        if item.item_type in ("clothes", "accessories")
        and (item.wear_count or 0) == 0
    ]

    top_item = top_items[0] if top_items else None
    overview = {
        "recorded_days": len({outfit.date for outfit in outfits}),
        "items_added": len(added),
        "items_worn": len(worn_item_ids),
        "wear_events": len(valid_logs),
        "wear_days": len({log.worn_on for log in valid_logs}),
        "utilization": utilization,
        "top_item": top_item,
        "top_color": _top(worn_color, color_labels, color_hexes)
        or _top(added_color, color_labels, color_hexes),
        "top_brand": _top(worn_brand),
        "top_added_group": _top(added_group, group_labels),
        "top_worn_group": _top(worn_group, group_labels),
        "makeup_days": len(makeup_days),
        "owned_clothes": len(owned),
    }

    return {
        "overview": overview,
        "unfilled_brand_count": unfilled_brand_count,
        "added": {
            "by_type": _counts(added_type, TYPE_LABELS),
            "by_group": _counts(added_group, group_labels, limit=100),
            "by_brand": _counts(added_brand, limit=100),
            "by_color": _counts(added_color, color_labels, color_hexes),
            "by_style": _counts(added_style, limit=100),
            "by_season": _counts(added_season, limit=100),
        },
        "worn": {
            "by_group": _counts(worn_group, group_labels, limit=100),
            "by_brand": _counts(worn_brand, limit=100),
            "by_color": _counts(worn_color, color_labels, color_hexes),
        },
        "top_items": top_items,
        "never_worn": never_worn,
        "never_worn_total": len(never_worn),
        "makeup": {
            "top_products": top_products,
            "by_group": _counts(makeup_group, group_labels),
            "by_brand": _counts(makeup_brand, limit=100),
            "by_color": _counts(makeup_color, color_labels, color_hexes),
            "by_look": _counts(makeup_look, MAKEUP_LOOK_LABELS),
        },
        "timeline": timeline,
    }
