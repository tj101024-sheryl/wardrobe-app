import { http } from "./api";

export type SizeCategory = "top" | "pants" | "skirt" | "dress" | "outer";
export type SizeSystem = "female" | "male" | "unisex";
export type FitPreference = "slim" | "regular" | "loose";
export type SizeMode = "auto" | "manual";

export type CategorySizePreference = {
  mode: SizeMode;
  preferred_length_cm?: number;
  tolerance_cm: number;
  preferred_size_label: string;
};

export type BodyProfile = {
  height_cm: number;
  weight_kg: number | null;
  size_system: SizeSystem;
  fit_preference: FitPreference;
  body_shape: string;
  body_type: string;
  audiences: string[];
  measurements: Record<string, number>;
  sizes: Partial<Record<SizeCategory, CategorySizePreference>>;
  updated_at?: string | null;
};

export const DEFAULT_BODY_PROFILE: BodyProfile = {
  height_cm: 0,
  weight_kg: null,
  size_system: "unisex",
  fit_preference: "regular",
  body_shape: "",
  body_type: "",
  audiences: [],
  measurements: {},
  sizes: {},
};

export const SIZE_CATEGORIES: {
  key: SizeCategory;
  label: string;
  lengthLabel: string;
  defaultStyle: string;
  hint: string;
}[] = [
  { key: "top", label: "上衣", lengthLabel: "衣長", defaultStyle: "regular", hint: "肩點垂直量到下擺" },
  { key: "pants", label: "褲子", lengthLabel: "褲長", defaultStyle: "regular", hint: "腰頭量到褲腳" },
  { key: "skirt", label: "裙子", lengthLabel: "裙長", defaultStyle: "knee", hint: "腰頭量到裙襬" },
  { key: "dress", label: "洋裝", lengthLabel: "全長", defaultStyle: "knee", hint: "肩點量到下襬" },
  { key: "outer", label: "外套", lengthLabel: "衣長", defaultStyle: "regular", hint: "肩點量到下擺" },
];

export const SIZE_SYSTEMS: { key: SizeSystem; label: string }[] = [
  { key: "female", label: "女裝" },
  { key: "male", label: "男裝" },
  { key: "unisex", label: "中性" },
];

export const FIT_PREFERENCES: { key: FitPreference; label: string }[] = [
  { key: "slim", label: "合身" },
  { key: "regular", label: "標準" },
  { key: "loose", label: "寬鬆" },
];

export const BODY_SHAPES = ["", "梨形", "蘋果形", "直筒", "倒三角", "沙漏"];

export type LengthStyle = {
  key: string;
  label: string;
  minRatio: number;
  maxRatio: number;
  note: string;
};

const COMMON_TOP: LengthStyle[] = [
  { key: "short", label: "短版", minRatio: 0.33, maxRatio: 0.36, note: "下擺約在髖骨上緣" },
  { key: "regular", label: "標準", minRatio: 0.37, maxRatio: 0.4, note: "下擺約在髖骨中間" },
  { key: "long", label: "長版", minRatio: 0.43, maxRatio: 0.47, note: "下擺約在大腿中段" },
];

export const LENGTH_STYLES: Record<SizeCategory, LengthStyle[]> = {
  top: COMMON_TOP,
  outer: [
    { key: "short", label: "短版", minRatio: 0.34, maxRatio: 0.37, note: "下擺約在髖骨上緣" },
    { key: "regular", label: "標準", minRatio: 0.38, maxRatio: 0.41, note: "下擺約在髖骨中間" },
    { key: "long", label: "長版", minRatio: 0.44, maxRatio: 0.48, note: "下擺約在大腿中段" },
  ],
  pants: [
    { key: "short", label: "短褲", minRatio: 0.28, maxRatio: 0.32, note: "約在大腿中段" },
    { key: "regular", label: "全長", minRatio: 0.6, maxRatio: 0.63, note: "腰頭到褲腳，蓋到鞋面" },
    { key: "long", label: "落地", minRatio: 0.64, maxRatio: 0.67, note: "褲腳堆在鞋面" },
  ],
  skirt: [
    { key: "short", label: "短裙", minRatio: 0.25, maxRatio: 0.29, note: "約在大腿中段" },
    { key: "knee", label: "及膝", minRatio: 0.33, maxRatio: 0.36, note: "約在膝蓋上下" },
    { key: "midi", label: "中長", minRatio: 0.4, maxRatio: 0.45, note: "約在小腿肚" },
    { key: "long", label: "長裙", minRatio: 0.5, maxRatio: 0.56, note: "約在腳踝" },
  ],
  dress: [
    { key: "short", label: "短洋裝", minRatio: 0.46, maxRatio: 0.5, note: "約在大腿中段" },
    { key: "knee", label: "及膝", minRatio: 0.55, maxRatio: 0.6, note: "約在膝蓋上下" },
    { key: "long", label: "長洋裝", minRatio: 0.65, maxRatio: 0.72, note: "約在腳踝" },
  ],
};

const SYSTEM_SHIFT: Record<SizeSystem, number> = {
  female: 0,
  unisex: 1,
  male: 2,
};

const FIT_SHIFT: Record<FitPreference, number> = {
  slim: -2,
  regular: 0,
  loose: 3,
};

export function categoryMeta(category: SizeCategory) {
  return SIZE_CATEGORIES.find((item) => item.key === category) ?? SIZE_CATEGORIES[0];
}

export function categoryForItem(category: string): SizeCategory | null {
  if (["top", "tee", "hoodie", "activewear-top", "sleepwear"].includes(category)) {
    return "top";
  }
  if (["pants", "long-pants", "shorts", "activewear", "activewear-pants"].includes(category)) {
    return "pants";
  }
  if (["skirt", "mini-skirt", "long-skirt"].includes(category)) {
    return "skirt";
  }
  if (category === "dress") return "dress";
  if (["outerwear", "windbreaker", "down-jacket", "light-outer"].includes(category)) {
    return "outer";
  }
  return null;
}

export function clampHeight(height: number): number {
  if (!Number.isFinite(height) || height <= 0) return 0;
  return Math.min(220, Math.max(120, Math.round(height)));
}

export function styleRange(
  height: number,
  category: SizeCategory,
  style: LengthStyle,
  system: SizeSystem,
  fit: FitPreference
): { min: number; max: number } {
  const h = clampHeight(height);
  const shift = SYSTEM_SHIFT[system] + FIT_SHIFT[fit];
  return {
    min: Math.round(h * style.minRatio + shift),
    max: Math.round(h * style.maxRatio + shift),
  };
}

export function defaultSizePreference(): CategorySizePreference {
  return {
    mode: "auto",
    preferred_length_cm: undefined,
    tolerance_cm: 3,
    preferred_size_label: "",
  };
}

export function systemSuggestion(
  profile: BodyProfile,
  category: SizeCategory
): { min: number; max: number; label: string; note: string } | null {
  if (!profile.height_cm) return null;
  const meta = categoryMeta(category);
  const style =
    LENGTH_STYLES[category].find((item) => item.key === meta.defaultStyle) ??
    LENGTH_STYLES[category][0];
  const range = styleRange(
    profile.height_cm,
    category,
    style,
    profile.size_system,
    profile.fit_preference
  );
  return { ...range, label: style.label, note: style.note };
}

export type ResolvedPreference = {
  min: number;
  max: number;
  source: "auto" | "manual";
  target?: number;
  tolerance?: number;
  label: string;
};

export function resolvePreference(
  profile: BodyProfile,
  category: SizeCategory
): ResolvedPreference | null {
  const manual = profile.sizes[category];
  if (
    manual?.mode === "manual" &&
    typeof manual.preferred_length_cm === "number"
  ) {
    const tolerance = manual.tolerance_cm ?? 3;
    return {
      min: Math.round(manual.preferred_length_cm - tolerance),
      max: Math.round(manual.preferred_length_cm + tolerance),
      source: "manual",
      target: manual.preferred_length_cm,
      tolerance,
      label: "我的習慣",
    };
  }
  const suggestion = systemSuggestion(profile, category);
  if (!suggestion) return null;
  return { ...suggestion, source: "auto" };
}

export type ItemSuitability = {
  status: "short" | "just" | "long";
  diff: number;
  preference: ResolvedPreference;
  lengthLabel: string;
};

export function itemSuitability(
  lengthCm: number | null | undefined,
  category: SizeCategory | null,
  profile: BodyProfile | null | undefined
): ItemSuitability | null {
  if (!lengthCm || !category || !profile || !profile.height_cm) return null;
  const preference = resolvePreference(profile, category);
  if (!preference) return null;
  const lengthLabel = categoryMeta(category).lengthLabel;
  if (lengthCm < preference.min) {
    return {
      status: "short",
      diff: Math.round((preference.min - lengthCm) * 10) / 10,
      preference,
      lengthLabel,
    };
  }
  if (lengthCm > preference.max) {
    return {
      status: "long",
      diff: Math.round((lengthCm - preference.max) * 10) / 10,
      preference,
      lengthLabel,
    };
  }
  return {
    status: "just",
    diff: 0,
    preference,
    lengthLabel,
  };
}

export function heightRangeForLength(
  lengthCm: number,
  category: SizeCategory,
  system: SizeSystem,
  fit: FitPreference
): { min: number; max: number } | null {
  if (!lengthCm || lengthCm <= 0) return null;
  const meta = categoryMeta(category);
  const style =
    LENGTH_STYLES[category].find((item) => item.key === meta.defaultStyle) ??
    LENGTH_STYLES[category][0];
  const shift = SYSTEM_SHIFT[system] + FIT_SHIFT[fit];
  const min = Math.round(((lengthCm - shift) / style.maxRatio) / 5) * 5;
  const max = Math.round(((lengthCm - shift) / style.minRatio) / 5) * 5;
  if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
  return {
    min: Math.max(120, Math.min(220, min)),
    max: Math.max(120, Math.min(220, max)),
  };
}

export function sizeLabel(system: SizeSystem): string {
  return SIZE_SYSTEMS.find((item) => item.key === system)?.label ?? "中性";
}

export function fitLabel(fit: FitPreference): string {
  return FIT_PREFERENCES.find((item) => item.key === fit)?.label ?? "標準";
}

export async function loadBodyProfile(): Promise<BodyProfile> {
  return http.get<BodyProfile>("/api/profile/body");
}

export async function saveBodyProfile(
  profile: BodyProfile
): Promise<BodyProfile> {
  return http.put<BodyProfile>("/api/profile/body", profile);
}
