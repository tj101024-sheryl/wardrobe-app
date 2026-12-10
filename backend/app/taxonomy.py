"""貼文分類的穩定 id 白名單（中文 label 只在前端 taxonomy.ts）。"""

TOPIC_IDS = {"outfit", "makeup", "skincare", "hair", "accessories", "life"}

STYLE_IDS = {
    "japanese",
    "korean",
    "western",
    "street",
    "minimal",
    "sweet",
    "sport",
    "casual",
}
OCCASION_IDS = {
    "daily",
    "date",
    "interview",
    "party",
    "work",
    "sport",
    "formal",
    "travel",
}
BODY_IDS = {"plus", "chubby", "petite", "tall", "pear", "apple", "standard"}
AUDIENCE_IDS = {"male", "female", "unisex"}
LEVEL_IDS = {"beginner", "advanced"}
TAG_IDS = {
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
    "season",
    "fragrance",
    "home",
}
SKIN_IDS = {"dry", "oily", "combination", "sensitive", "normal"}
HAIR_LENGTH_IDS = {"short", "medium", "long"}
ACCESSORY_KIND_IDS = {"bag", "shoes", "hat", "accessory", "glasses"}

GROUP_IDS = {
    "style": STYLE_IDS,
    "occasion": OCCASION_IDS,
    "body": BODY_IDS,
    "audience": AUDIENCE_IDS,
    "level": LEVEL_IDS,
    "tag": TAG_IDS,
    "skin": SKIN_IDS,
    "hair_length": HAIR_LENGTH_IDS,
    "accessory_kind": ACCESSORY_KIND_IDS,
}

GROUP_FIELD = {
    "style": "styles",
    "occasion": "occasions",
    "body": "body_types",
    "audience": "audiences",
    "level": "level",
    "tag": "tags",
    "skin": "skin_types",
    "hair_length": "hair_lengths",
    "accessory_kind": "accessory_kinds",
}

FIELD_GROUP = {field: group for group, field in GROUP_FIELD.items()}

TOPIC_GROUPS = {
    "outfit": ["style", "occasion", "body", "audience", "tag"],
    "makeup": ["style", "occasion", "level", "tag"],
    "skincare": ["skin", "level", "tag"],
    "hair": ["hair_length", "style", "level", "tag"],
    "accessories": ["accessory_kind", "style", "occasion", "tag"],
    "life": ["tag"],
}

# 舊資料轉換：只做一次性的名稱／舊 id 對照。
LEGACY_STYLE = {
    "sporty": "sport",
    "natural": "casual",
    "special": "street",
    "運動": "sport",
    "自然": "casual",
    "自然素顏感": "casual",
    "個性": "street",
    "特殊妝": "street",
}
LEGACY_OCCASION = {
    "daily": "daily",
    "date": "date",
    "interview": "interview",
    "party": "party",
    "work": "work",
    "sport": "sport",
    "formal": "formal",
    "travel": "travel",
    "日常": "daily",
    "約會": "date",
    "面試": "interview",
    "派對": "party",
    "上班": "work",
    "運動": "sport",
    "正式": "formal",
    "旅行": "travel",
}
TAG_TO_OCCASION = {
    "date": "date",
    "work": "work",
    "travel": "travel",
    "sport": "sport",
}
BODY_SHAPE_TO_BODY_TYPE = {
    "梨形": "pear",
    "蘋果形": "apple",
}
AUDIENCE_LEGACY = {
    "male": "male",
    "female": "female",
    "unisex": "unisex",
    "男生": "male",
    "女生": "female",
    "中性": "unisex",
}


def clean_ids(values, allowed: set[str], limit: int | None = None) -> list[str]:
    result: list[str] = []
    for value in values or []:
        key = str(value).strip()
        if key and key in allowed and key not in result:
            result.append(key)
    return result[:limit] if limit else result


def clean_details(payload: dict) -> dict[str, list[str]]:
    return {
        field: clean_ids(payload.get(field) or [], GROUP_IDS[group])
        for group, field in GROUP_FIELD.items()
        if group != "level"
    }
