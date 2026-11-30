import { http } from "./api";

export type ThermalPreset =
  | "very_cold"
  | "cold"
  | "normal"
  | "hot"
  | "very_hot"
  | "custom";

export type ThermalSample = {
  id: number;
  date: string;
  temp_c: number;
  feels_like_c: number;
  rain_prob: number;
  weather_text: string;
  warmth_level: number;
  implied_offset_c: number;
  item_count: number;
  created_at: string;
};

export type ThermalProfile = {
  offset_c: number;
  preset: ThermalPreset;
  enabled: boolean;
  learn_from_history: boolean;
  calibration: Record<string, unknown>;
  learned_offset_c?: number;
  effective_offset_c?: number;
  sample_count?: number;
  minimum_samples?: number;
  samples?: ThermalSample[];
  updated_at?: string | null;
};

export const DEFAULT_THERMAL_PROFILE: ThermalProfile = {
  offset_c: 0,
  preset: "normal",
  enabled: true,
  learn_from_history: true,
  calibration: {},
  learned_offset_c: 0,
  effective_offset_c: 0,
  sample_count: 0,
  minimum_samples: 3,
  samples: [],
};

export const THERMAL_PRESETS: {
  key: ThermalPreset;
  label: string;
  offset: number;
  note: string;
}[] = [
  { key: "very_cold", label: "很怕冷", offset: -5, note: "夏天也想帶薄外套" },
  { key: "cold", label: "怕冷", offset: -3, note: "比多數人早一步加外套" },
  { key: "normal", label: "正常", offset: 0, note: "照一般天氣穿" },
  { key: "hot", label: "怕熱", offset: 3, note: "比多數人晚一點加外套" },
  { key: "very_hot", label: "很怕熱", offset: 5, note: "冬天也想穿薄一點" },
];

export const OFFSET_OPTIONS = [-6, -5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5, 6];

export function thermalBand(effective: number): string {
  if (effective >= 28) return "炎熱";
  if (effective >= 23) return "舒適";
  if (effective >= 18) return "微涼";
  if (effective >= 13) return "偏涼";
  return "寒冷";
}

export function thermalLabel(profile: ThermalProfile): string {
  if (!profile.enabled) return "未套用";
  const preset = THERMAL_PRESETS.find((item) => item.key === profile.preset);
  if (preset) return preset.label;
  return profile.offset_c === 0
    ? "正常"
    : profile.offset_c < 0
    ? "偏怕冷"
    : "偏怕熱";
}

export function offsetText(offset: number): string {
  if (offset === 0) return "±0°C";
  return `${offset > 0 ? "+" : ""}${offset}°C`;
}

export function combinedThermalOffset(
  manual: number,
  learned: number,
  learnEnabled: boolean,
  sampleCount: number
): number {
  if (!learnEnabled || sampleCount < 3) return manual;
  if (Math.abs(manual) >= 0.1 && Math.abs(learned) >= 0.1) {
    return Math.round((manual * 0.4 + learned * 0.6) * 10) / 10;
  }
  return Math.abs(learned) >= 0.1 ? learned : manual;
}

export async function loadThermalProfile(): Promise<ThermalProfile> {
  return http.get<ThermalProfile>("/api/profile/thermal");
}

export async function saveThermalProfile(
  profile: ThermalProfile
): Promise<ThermalProfile> {
  return http.put<ThermalProfile>("/api/profile/thermal", profile);
}
