// 發文細節與動態篩選的唯一分類來源。
// 只存穩定 id，畫面一律顯示 label。

export type TopicId =
  | "outfit"
  | "makeup"
  | "skincare"
  | "hair"
  | "accessories"
  | "life";

export type DetailGroupId =
  | "style"
  | "occasion"
  | "body"
  | "audience"
  | "level"
  | "tag"
  | "skin"
  | "hair_length"
  | "accessory_kind";

export type DetailOption = { id: string; label: string };

export type PickerGroup = {
  id: string;
  label: string;
  options: DetailOption[];
  single?: boolean;
};

export const TOPICS: { id: TopicId; label: string }[] = [
  { id: "outfit", label: "穿搭" },
  { id: "makeup", label: "妝容" },
  { id: "skincare", label: "保養" },
  { id: "hair", label: "髮型" },
  { id: "accessories", label: "配件" },
  { id: "life", label: "生活" },
];

export const DETAIL_GROUPS: Record<DetailGroupId, PickerGroup> = {
  style: {
    id: "style",
    label: "風格",
    options: [
      { id: "japanese", label: "日系" },
      { id: "korean", label: "韓系" },
      { id: "western", label: "歐美" },
      { id: "street", label: "街頭" },
      { id: "minimal", label: "簡約" },
      { id: "sweet", label: "甜美" },
      { id: "sport", label: "運動風" },
      { id: "casual", label: "休閒" },
    ],
  },
  occasion: {
    id: "occasion",
    label: "場合",
    options: [
      { id: "daily", label: "日常" },
      { id: "date", label: "約會" },
      { id: "interview", label: "面試" },
      { id: "party", label: "派對" },
      { id: "work", label: "上班" },
      { id: "sport", label: "運動" },
      { id: "formal", label: "正式" },
      { id: "travel", label: "旅行" },
    ],
  },
  body: {
    id: "body",
    label: "身型",
    options: [
      { id: "plus", label: "大尺碼" },
      { id: "chubby", label: "微胖" },
      { id: "petite", label: "小隻" },
      { id: "tall", label: "高挑" },
      { id: "pear", label: "梨形" },
      { id: "apple", label: "蘋果形" },
      { id: "standard", label: "標準" },
    ],
  },
  audience: {
    id: "audience",
    label: "適合對象",
    options: [
      { id: "male", label: "男生" },
      { id: "female", label: "女生" },
      { id: "unisex", label: "中性" },
    ],
  },
  level: {
    id: "level",
    label: "程度",
    single: true,
    options: [
      { id: "beginner", label: "新手" },
      { id: "advanced", label: "進階" },
    ],
  },
  tag: {
    id: "tag",
    label: "內容標籤",
    options: [
      { id: "tutorial", label: "教學" },
      { id: "review", label: "產品推薦" },
      { id: "unboxing", label: "開箱" },
      { id: "vlog", label: "Vlog" },
      { id: "thoughts", label: "心得" },
      { id: "comparison", label: "比較" },
      { id: "remake", label: "改造" },
      { id: "inspiration", label: "靈感" },
      { id: "question", label: "問題" },
      { id: "deal", label: "優惠" },
      { id: "secondhand", label: "二手" },
      { id: "sustainable", label: "永續" },
      { id: "season", label: "季節" },
      { id: "fragrance", label: "香氛" },
      { id: "home", label: "居家" },
    ],
  },
  skin: {
    id: "skin",
    label: "膚質",
    options: [
      { id: "dry", label: "乾性" },
      { id: "oily", label: "油性" },
      { id: "combination", label: "混合" },
      { id: "sensitive", label: "敏感" },
      { id: "normal", label: "中性" },
    ],
  },
  hair_length: {
    id: "hair_length",
    label: "長度",
    options: [
      { id: "short", label: "短髮" },
      { id: "medium", label: "中長髮" },
      { id: "long", label: "長髮" },
    ],
  },
  accessory_kind: {
    id: "accessory_kind",
    label: "種類",
    options: [
      { id: "bag", label: "包包" },
      { id: "shoes", label: "鞋子" },
      { id: "hat", label: "帽子" },
      { id: "accessory", label: "飾品" },
      { id: "glasses", label: "眼鏡" },
    ],
  },
};

export const TOPIC_GROUPS: Record<TopicId, DetailGroupId[]> = {
  outfit: ["style", "occasion", "body", "audience", "tag"],
  makeup: ["style", "occasion", "level", "tag"],
  skincare: ["skin", "level", "tag"],
  hair: ["hair_length", "style", "level", "tag"],
  accessories: ["accessory_kind", "style", "occasion", "tag"],
  life: ["tag"],
};

export const ALL_DETAIL_GROUPS: DetailGroupId[] = [
  "style",
  "occasion",
  "body",
  "audience",
  "level",
  "tag",
  "skin",
  "hair_length",
  "accessory_kind",
];

export type DetailValues = Record<DetailGroupId, string[]>;

export const EMPTY_DETAILS: DetailValues = {
  style: [],
  occasion: [],
  body: [],
  audience: [],
  level: [],
  tag: [],
  skin: [],
  hair_length: [],
  accessory_kind: [],
};

export function topicLabel(id: string) {
  return TOPICS.find((topic) => topic.id === id)?.label ?? id;
}

export function optionLabel(groupId: string, id: string) {
  return (
    DETAIL_GROUPS[groupId as DetailGroupId]?.options.find(
      (option) => option.id === id
    )?.label ?? id
  );
}

export function groupsForTopics(topics: TopicId[]): DetailGroupId[] {
  const result: DetailGroupId[] = [];
  topics.forEach((topic) => {
    (TOPIC_GROUPS[topic] ?? []).forEach((group) => {
      if (!result.includes(group)) result.push(group);
    });
  });
  return result;
}

export function detailGroupsForTopics(topics: TopicId[]): PickerGroup[] {
  return groupsForTopics(topics).map((group) => DETAIL_GROUPS[group]);
}

export function allDetailGroups(): PickerGroup[] {
  return ALL_DETAIL_GROUPS.map((group) => DETAIL_GROUPS[group]);
}

export function detailCount(values: DetailValues): number {
  return Object.values(values).reduce((sum, list) => sum + list.length, 0);
}

export function selectedDetailChips(
  values: DetailValues,
  groups: DetailGroupId[]
): { group: DetailGroupId; value: string; label: string }[] {
  const chips: { group: DetailGroupId; value: string; label: string }[] = [];
  groups.forEach((group) => {
    (values[group] ?? []).forEach((value) => {
      chips.push({ group, value, label: optionLabel(group, value) });
    });
  });
  return chips;
}

/** 清掉不屬於目前主題的群組，去除重複，程度只留第一個。 */
export function pruneDetails(
  values: DetailValues,
  groups: DetailGroupId[]
): DetailValues {
  const next: DetailValues = { ...EMPTY_DETAILS };
  groups.forEach((group) => {
    const allowed = new Set(
      DETAIL_GROUPS[group].options.map((option) => option.id)
    );
    const unique: string[] = [];
    (values[group] ?? []).forEach((value) => {
      if (allowed.has(value) && !unique.includes(value)) unique.push(value);
    });
    next[group] = DETAIL_GROUPS[group].single ? unique.slice(0, 1) : unique;
  });
  return next;
}

export function toggleDetail(
  values: DetailValues,
  group: DetailGroupId,
  value: string
): DetailValues {
  const current = values[group] ?? [];
  const active = current.includes(value);
  if (DETAIL_GROUPS[group].single) {
    return { ...values, [group]: active ? [] : [value] };
  }
  return {
    ...values,
    [group]: active
      ? current.filter((item) => item !== value)
      : [...current, value],
  };
}

export type DetailSource = {
  styles?: string[] | null;
  occasions?: string[] | null;
  body_types?: string[] | null;
  audiences?: string[] | null;
  level?: string | null;
  tags?: string[] | null;
  skin_types?: string[] | null;
  hair_lengths?: string[] | null;
  accessory_kinds?: string[] | null;
};

export function detailsFromPost(post: DetailSource): DetailValues {
  return pruneDetails(
    {
      style: post.styles ?? [],
      occasion: post.occasions ?? [],
      body: post.body_types ?? [],
      audience: post.audiences ?? [],
      level: post.level ? [post.level] : [],
      tag: post.tags ?? [],
      skin: post.skin_types ?? [],
      hair_length: post.hair_lengths ?? [],
      accessory_kind: post.accessory_kinds ?? [],
    },
    ALL_DETAIL_GROUPS
  );
}

export function detailsToPayload(values: DetailValues) {
  return {
    styles: values.style,
    occasions: values.occasion,
    body_types: values.body,
    audiences: values.audience,
    level: values.level[0] ?? "beginner",
    tags: values.tag,
    skin_types: values.skin,
    hair_lengths: values.hair_length,
    accessory_kinds: values.accessory_kind,
  };
}

export function groupsForDomain(domain: string): DetailGroupId[] {
  if (domain === "all") return ALL_DETAIL_GROUPS;
  if (domain in TOPIC_GROUPS) {
    return TOPIC_GROUPS[domain as TopicId];
  }
  return ALL_DETAIL_GROUPS;
}
