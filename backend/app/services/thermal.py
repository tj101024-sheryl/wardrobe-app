from __future__ import annotations

import copy


def base_temp(weather: dict) -> float:
    current = weather.get("current") or {}
    value = current.get("feels_like_c")
    if value is None:
        value = current.get("temp_c")
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


def apply_thermal(
    weather: dict,
    offset_c: float = 0,
    enabled: bool = True,
) -> dict:
    """回傳加上個人體感偏移的天氣；不改動原本的 weather。"""
    result = copy.deepcopy(weather)
    current = result.setdefault("current", {})
    base = base_temp(result)
    offset = float(offset_c) if enabled else 0.0
    effective = round(base + offset, 1)
    current["thermal_base_c"] = base
    current["thermal_offset_c"] = round(offset, 1)
    current["effective_temp_c"] = effective
    return result


def effective_temp(weather: dict) -> float:
    current = weather.get("current") or {}
    value = current.get("effective_temp_c")
    if value is None:
        value = current.get("feels_like_c")
    if value is None:
        value = current.get("temp_c")
    try:
        return float(value or 0)
    except (TypeError, ValueError):
        return 0.0


LONG_BOTTOM = {
    "pants",
    "long-pants",
    "skirt",
    "long-skirt",
    "dress",
}
SHORT_BOTTOM = {"shorts", "mini-skirt", "sandals"}
TOPS = {"top", "tee", "hoodie", "activewear-top", "sleepwear", "dress"}
MID_OUTER = {"outerwear", "windbreaker", "light-outer"}
HEAVY_OUTER = {"down-jacket"}
WARM_ACCESSORY = {"scarf", "gloves"}


def outfit_warmth(items: list) -> float | None:
    """把一套穿搭轉成 1（最輕薄）到 5（最厚重）的保暖層級。"""
    wear = [
        item
        for item in items
        if getattr(item, "item_type", "") in ("clothes", "accessories")
    ]
    if not wear:
        return None
    categories = {getattr(item, "category", "") for item in wear}
    seasons = " ".join(getattr(item, "season", "") or "" for item in wear)
    tags = " ".join(getattr(item, "weather", "") or "" for item in wear)

    level = 1.0
    if categories & TOPS:
        level += 0.3
    if categories & LONG_BOTTOM:
        level += 0.8
    if "hoodie" in categories:
        level += 0.5
    if categories & MID_OUTER:
        level += 1.3
    if categories & HEAVY_OUTER:
        level += 2.2
    if categories & WARM_ACCESSORY:
        level += 0.8
    if categories & SHORT_BOTTOM:
        level -= 0.8
    if "冬" in seasons:
        level += 0.2
    if "冷" in tags:
        level += 0.2
    return round(min(5.0, max(1.0, level)), 1)


def expected_warmth(temp: float) -> float:
    if temp >= 30:
        return 1.0
    if temp >= 26:
        return 1.3
    if temp >= 22:
        return 2.0
    if temp >= 18:
        return 2.7
    if temp >= 14:
        return 3.4
    if temp >= 10:
        return 4.0
    if temp >= 5:
        return 4.6
    return 5.0


def implied_offset(temp: float, warmth: float) -> float:
    # 穿得比這個溫度應有的層級更厚 → 這個人偏怕冷 → 負偏移。
    value = (expected_warmth(temp) - warmth) * 3.0
    return round(min(6.0, max(-6.0, value)), 1)


def learned_offset(samples: list) -> float:
    """samples: 最近的 WearSample（新到舊）；少於 3 筆先不學習。"""
    if len(samples) < 3:
        return 0.0
    total = 0.0
    weight = 0.0
    for index, sample in enumerate(samples[:60]):
        # 越近的紀錄權重越高
        w = 1.0 + max(0, 20 - index) * 0.02
        total += float(sample.implied_offset_c or 0) * w
        weight += w
    if weight == 0:
        return 0.0
    return round(min(6.0, max(-6.0, total / weight)), 1)


def combined_offset(
    manual_offset: float,
    learned: float,
    learn_enabled: bool,
    sample_count: int,
) -> float:
    if not learn_enabled or sample_count < 3:
        return round(float(manual_offset), 1)
    manual = float(manual_offset or 0)
    if abs(manual) >= 0.1 and abs(learned) >= 0.1:
        return round(min(8.0, max(-8.0, manual * 0.4 + learned * 0.6)), 1)
    return round(learned if abs(learned) >= 0.1 else manual, 1)

