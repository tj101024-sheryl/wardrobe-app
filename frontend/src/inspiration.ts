export type InspirationKind = "outfit" | "makeup";

export type InspirationSource =
  | "xhs"
  | "instagram"
  | "threads"
  | "feed"
  | "upload"
  | "other_link";

export type InspirationContentType = "image_text" | "video" | "tutorial";

export type InspirationStatus =
  | "saved"
  | "inbox"
  | "detached"
  | "source_deleted";

export type InspirationTag = {
  kind: InspirationKind;
  subcategory: string | null;
};

export type InspirationItem = {
  id: number;
  source_type: InspirationSource;
  source_url: string | null;
  feed_post_id: number | null;
  creator_name: string;
  title: string;
  cover_url: string | null;
  content_type: InspirationContentType;
  note: string;
  status: InspirationStatus;
  tags: InspirationTag[];
  outfit_match_count: number;
  makeup_match_count: number;
  created_at: string;
  updated_at: string;
};

export type InspirationPreview = {
  url: string;
  resolved_url: string;
  source_type: InspirationSource;
  title: string;
  cover_url: string;
  content_type: InspirationContentType;
  detected_kind: InspirationKind | null;
  detected_subcategory: string | null;
  also_kind: boolean;
  fetched: boolean;
};

export const INSPIRATION_KIND_LABEL: Record<InspirationKind, string> = {
  outfit: "穿搭",
  makeup: "妝容",
};

export const INSPIRATION_KIND_TITLE: Record<InspirationKind, string> = {
  outfit: "穿搭靈感庫",
  makeup: "妝容靈感庫",
};

export const INSPIRATION_SUBCATEGORIES: Record<
  InspirationKind,
  { key: string; label: string }[]
> = {
  outfit: [
    { key: "commute", label: "通勤" },
    { key: "date", label: "約會" },
    { key: "item", label: "單品推薦" },
    { key: "sport", label: "運動" },
    { key: "travel", label: "旅行" },
    { key: "formal", label: "正式" },
    { key: "other", label: "其他" },
  ],
  makeup: [
    { key: "tutorial", label: "教學" },
    { key: "review", label: "產品推薦" },
    { key: "eye", label: "眼妝" },
    { key: "base", label: "底妝" },
    { key: "lip", label: "唇妝" },
    { key: "skincare", label: "保養" },
    { key: "other", label: "其他" },
  ],
};

export const INSPIRATION_SOURCE_OPTIONS: {
  key: InspirationSource | "all";
  label: string;
}[] = [
  { key: "all", label: "全部來源" },
  { key: "xhs", label: "小紅書" },
  { key: "instagram", label: "IG" },
  { key: "threads", label: "Threads" },
  { key: "feed", label: "動態" },
  { key: "upload", label: "自己上傳" },
  { key: "other_link", label: "其他連結" },
];

export const INSPIRATION_SOURCE_LABEL: Record<InspirationSource, string> = {
  xhs: "小紅書",
  instagram: "IG",
  threads: "Threads",
  feed: "動態",
  upload: "自己上傳",
  other_link: "其他連結",
};

export const INSPIRATION_CONTENT_LABEL: Record<
  InspirationContentType,
  string
> = {
  image_text: "圖文",
  video: "影片",
  tutorial: "教學",
};

export function inspirationSubcategoryLabel(
  kind: InspirationKind,
  key: string | null
): string {
  if (!key) return "未分類";
  return (
    INSPIRATION_SUBCATEGORIES[kind].find((row) => row.key === key)?.label ??
    "未分類"
  );
}

export function inspirationTagsOf(
  item: InspirationItem,
  kind: InspirationKind
): InspirationTag[] {
  return item.tags.filter((tag) => tag.kind === kind);
}

export function inspirationHasKind(
  item: InspirationItem,
  kind: InspirationKind
): boolean {
  return item.tags.some((tag) => tag.kind === kind);
}
