import { http } from "./api";
import { InsightsData } from "./types";

export type InsightCategory = "year" | "quarter" | "season" | "month";
export type SeasonKey = "spring" | "summer" | "autumn" | "winter";

export type InsightPeriod = {
  category: InsightCategory;
  label: string;
  from: string;
  to: string;
};

export type PeriodSelection = {
  quarter: number;
  season: SeasonKey;
  month: number;
};

function iso(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function lastDay(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

export const PERIOD_CATEGORIES: {
  key: InsightCategory;
  label: string;
}[] = [
  { key: "year", label: "年度" },
  { key: "quarter", label: "季度" },
  { key: "season", label: "季節" },
  { key: "month", label: "月份" },
];

export const QUARTER_OPTIONS = [1, 2, 3, 4];

export const SEASON_OPTIONS: { key: SeasonKey; label: string }[] = [
  { key: "spring", label: "春" },
  { key: "summer", label: "夏" },
  { key: "autumn", label: "秋" },
  { key: "winter", label: "冬" },
];

export const MONTH_OPTIONS = Array.from({ length: 12 }, (_, index) => index + 1);

export function currentSelection(now = new Date()): PeriodSelection {
  const month = now.getMonth() + 1;
  const quarter = Math.floor((month - 1) / 3) + 1;
  const season: SeasonKey =
    month >= 3 && month <= 5
      ? "spring"
      : month >= 6 && month <= 8
      ? "summer"
      : month >= 9 && month <= 11
      ? "autumn"
      : "winter";
  return { quarter, season, month };
}

export function periodFor(
  year: number,
  category: InsightCategory,
  selection: PeriodSelection
): InsightPeriod {
  if (category === "year") {
    return {
      category,
      label: `${year} 年度`,
      from: iso(year, 1, 1),
      to: iso(year, 12, 31),
    };
  }
  if (category === "quarter") {
    const quarter = Math.min(4, Math.max(1, selection.quarter));
    const startMonth = (quarter - 1) * 3 + 1;
    const endMonth = startMonth + 2;
    return {
      category,
      label: `${year} Q${quarter}`,
      from: iso(year, startMonth, 1),
      to: iso(year, endMonth, lastDay(year, endMonth)),
    };
  }
  if (category === "month") {
    const month = Math.min(12, Math.max(1, selection.month));
    return {
      category,
      label: `${year} ${month} 月`,
      from: iso(year, month, 1),
      to: iso(year, month, lastDay(year, month)),
    };
  }
  if (selection.season === "spring") {
    return {
      category,
      label: `${year} 春季`,
      from: iso(year, 3, 1),
      to: iso(year, 5, 31),
    };
  }
  if (selection.season === "summer") {
    return {
      category,
      label: `${year} 夏季`,
      from: iso(year, 6, 1),
      to: iso(year, 8, 31),
    };
  }
  if (selection.season === "autumn") {
    return {
      category,
      label: `${year} 秋季`,
      from: iso(year, 9, 1),
      to: iso(year, 11, 30),
    };
  }
  return {
    category,
    label: `${year}–${year + 1} 冬季`,
    from: iso(year, 12, 1),
    to: iso(year + 1, 2, lastDay(year + 1, 2)),
  };
}

export async function loadInsights(
  from: string,
  to: string
): Promise<InsightsData> {
  return http.get<InsightsData>(
    `/api/insights?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  );
}

export function monthLabel(value: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  return match ? `${Number(match[2])} 月` : value;
}
