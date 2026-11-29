"""靈感庫的固定設定：子分類、關鍵字與自動判斷規則。

這份檔案是純資料與純函式，不碰資料庫，方便單元測試。
"""

from __future__ import annotations

KIND_LABEL = {"outfit": "穿搭", "makeup": "妝容"}

SUBCATEGORIES: dict[str, list[tuple[str, str]]] = {
    "outfit": [
        ("commute", "通勤"),
        ("date", "約會"),
        ("item", "單品推薦"),
        ("sport", "運動"),
        ("travel", "旅行"),
        ("formal", "正式"),
        ("other", "其他"),
    ],
    "makeup": [
        ("tutorial", "教學"),
        ("review", "產品推薦"),
        ("eye", "眼妝"),
        ("base", "底妝"),
        ("lip", "唇妝"),
        ("skincare", "保養"),
        ("other", "其他"),
    ],
}

SUBCATEGORY_LABELS: dict[str, dict[str, str]] = {
    kind: {key: label for key, label in values}
    for kind, values in SUBCATEGORIES.items()
}

# 繁體、簡體與英文都收；命中數會累加。
KIND_KEYWORDS: dict[str, list[str]] = {
    "outfit": [
        "穿搭",
        "ootd",
        "搭配",
        "單品",
        "单品",
        "外套",
        "洋裝",
        "洋装",
        "上衣",
        "褲",
        "裤",
        "裙",
        "鞋",
        "包包",
        "配件",
        "通勤",
        "約會",
        "约会",
        "outfit",
        "lookbook",
        "style",
        "fashion",
        "coordinate",
    ],
    "makeup": [
        "妝",
        "妆",
        "彩妝",
        "彩妆",
        "化妝",
        "化妆",
        "眼影",
        "底妝",
        "底妆",
        "唇",
        "口红",
        "口紅",
        "粉底",
        "保養",
        "保养",
        "護膚",
        "护肤",
        "精華",
        "精华",
        "面膜",
        "卸妝",
        "卸妆",
        "makeup",
        "skincare",
        "lipstick",
        "foundation",
        "eyeshadow",
        "blush",
        "serum",
        "moisturizer",
    ],
}

SUBCATEGORY_KEYWORDS: dict[str, dict[str, list[str]]] = {
    "outfit": {
        "commute": ["通勤", "上班", "辦公室", "办公室", "office", "commute"],
        "date": ["約會", "约会", "date"],
        "item": ["單品", "单品", "推薦", "推荐", "必買", "必买", "item"],
        "sport": ["運動", "运动", "健身", "跑步", "sport", "gym"],
        "travel": ["旅行", "出遊", "出游", "旅遊", "旅游", "travel"],
        "formal": ["正式", "面試", "面试", "婚禮", "婚礼", "formal"],
    },
    "makeup": {
        "tutorial": ["教學", "教学", "步驟", "步骤", "tutorial", "how to"],
        "review": ["推薦", "推荐", "評測", "评测", "開箱", "开箱", "review"],
        "eye": ["眼影", "眼妝", "眼妆", "睫毛", "眼線", "眼线", "eyeshadow"],
        "base": ["底妝", "底妆", "粉底", "氣墊", "气垫", "遮瑕", "foundation"],
        "lip": ["唇", "口紅", "口红", "唇釉", "lipstick", "lip"],
        "skincare": ["保養", "保养", "護膚", "护肤", "精華", "精华", "面膜", "skincare"],
    },
}

TUTORIAL_KEYWORDS = ["教學", "教学", "步驟", "步骤", "tutorial", "how to"]
VIDEO_KEYWORDS = ["影片", "视频", "video", "reels", "short"]

# 命中數差至少 2 才算「明顯」。
MIN_KIND_MARGIN = 2
# 兩邊各自至少命中這麼多，才預勾「同時加入」。
MIN_BOTH_HITS = 2


def _text(value: str) -> str:
    return (value or "").lower().replace(" ", "").replace("\u3000", "")


def _hits(text: str, keywords: list[str]) -> int:
    # 長字優先比對，避免「唇釉」又被「唇」重複計算。
    remaining = text
    total = 0
    for keyword in sorted(keywords, key=len, reverse=True):
        value = _text(keyword)
        if not value:
            continue
        count = remaining.count(value)
        if count:
            total += count
            remaining = remaining.replace(value, " ")
    return total


def detect_kind(text: str) -> tuple[str | None, bool]:
    """回傳 (命中的庫, 是否兩邊都明顯)。"""
    normalized = _text(text)
    outfit = _hits(normalized, KIND_KEYWORDS["outfit"])
    makeup = _hits(normalized, KIND_KEYWORDS["makeup"])
    both = outfit >= MIN_BOTH_HITS and makeup >= MIN_BOTH_HITS
    if outfit - makeup >= MIN_KIND_MARGIN:
        return "outfit", both
    if makeup - outfit >= MIN_KIND_MARGIN:
        return "makeup", both
    return None, both


def detect_subcategory(kind: str | None, text: str) -> str | None:
    if kind not in SUBCATEGORY_KEYWORDS:
        return None
    normalized = _text(text)
    best_key = None
    best_hits = 0
    for key, keywords in SUBCATEGORY_KEYWORDS[kind].items():
        hits = _hits(normalized, keywords)
        if hits > best_hits:
            best_key = key
            best_hits = hits
    return best_key


def detect_content_type(text: str, has_video: bool = False) -> str:
    normalized = _text(text)
    if any(_text(keyword) in normalized for keyword in TUTORIAL_KEYWORDS):
        return "tutorial"
    if has_video or any(
        _text(keyword) in normalized for keyword in VIDEO_KEYWORDS
    ):
        return "video"
    return "image_text"


def classify(
    text: str, has_video: bool = False
) -> dict[str, object]:
    kind, both = detect_kind(text)
    return {
        "detected_kind": kind,
        "detected_subcategory": detect_subcategory(kind, text),
        "also_kind": both,
        "content_type": detect_content_type(text, has_video),
    }


def valid_subcategory(kind: str, key: str | None) -> bool:
    if not key:
        return True
    return key in SUBCATEGORY_LABELS.get(kind, {})
