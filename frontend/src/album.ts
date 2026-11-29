import {
  CATEGORY_LABEL,
  Item,
  Outfit,
  OutfitTab,
} from "./types";
import {
  addDays,
  monthGrid,
  parseYmd,
  startOfWeek,
  ymd,
} from "./date";

export type DayState = "photo" | "itemsOnly" | "empty" | "future";

export type PhotoDay = { date: string; photo: string };

export type PeriodSummary = {
  recordedDays: number;
  photoDays: PhotoDay[];
  topItem: { name: string; count: number } | null;
  topBrand: { name: string; count: number } | null;
};

export type RecordIndex = Map<string, Outfit[]>;

export function dayPhoto(
  record: Outfit | null | undefined,
  mode: OutfitTab
): string | null {
  if (!record) return null;
  return (mode === "outfit" ? record.photo_url : record.makeup_photo_url) ?? null;
}

export function dayItems(
  record: Outfit | null | undefined,
  mode: OutfitTab
): Item[] {
  if (!record) return [];
  return mode === "outfit"
    ? record.items.map((row) => row.item)
    : record.products.map((row) => row.item);
}

export function dayRecorded(
  record: Outfit | null | undefined,
  mode: OutfitTab
): boolean {
  return !!dayPhoto(record, mode) || dayItems(record, mode).length > 0;
}

export function buildIndex(records: Outfit[]): RecordIndex {
  const index: RecordIndex = new Map();
  records.forEach((record) => {
    const list = index.get(record.date);
    if (list) list.push(record);
    else index.set(record.date, [record]);
  });
  index.forEach((list) => list.sort((a, b) => b.id - a.id));
  return index;
}

/** 一天可能有多筆紀錄；優先取該模式有內容的那筆，否則取最新一筆。 */
export function recordFor(
  index: RecordIndex,
  date: string,
  mode: OutfitTab
): Outfit | null {
  const list = index.get(date);
  if (!list || list.length === 0) return null;
  return list.find((record) => dayRecorded(record, mode)) ?? list[0];
}

export function dayState(
  record: Outfit | null,
  date: string,
  today: string,
  mode: OutfitTab
): DayState {
  if (date > today) return "future";
  if (dayPhoto(record, mode)) return "photo";
  if (dayItems(record, mode).length > 0) return "itemsOnly";
  return "empty";
}

export function itemLabel(item: Item): string {
  const name = (item.name || "").trim();
  if (name) return name;
  const detail = [item.brand, item.shade].map((s) => (s || "").trim()).filter(Boolean);
  if (detail.length) return detail.join(" ");
  return CATEGORY_LABEL[item.category] || "品項";
}

export function brandsFor(items: Item[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  items.forEach((item) => {
    const brand = (item.brand || "").trim();
    if (!brand || seen.has(brand)) return;
    seen.add(brand);
    out.push(brand);
  });
  return out;
}

export function monthOf(cursor: Date): number {
  return cursor.getMonth() + 1;
}

export function monthLabel(cursor: Date): string {
  return `${monthOf(cursor)} 月`;
}

export function monthDates(cursor: Date): Date[] {
  return monthGrid(cursor.getFullYear(), monthOf(cursor)).filter(
    (day): day is Date => day !== null
  );
}

export function weekDatesFrom(start: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function weekLabel(start: Date): string {
  const end = addDays(start, 6);
  return `${start.getMonth() + 1}/${start.getDate()} – ${
    end.getMonth() + 1
  }/${end.getDate()}`;
}

export function rangeFor(
  expanded: boolean,
  monthCursor: Date,
  weekCursor: Date
): { from: string; to: string } {
  if (expanded) {
    const dates = monthDates(monthCursor);
    return { from: ymd(dates[0]), to: ymd(dates[dates.length - 1]) };
  }
  return { from: ymd(weekCursor), to: ymd(addDays(weekCursor, 6)) };
}

export function datesFor(
  expanded: boolean,
  monthCursor: Date,
  weekCursor: Date
): string[] {
  const dates = expanded
    ? monthDates(monthCursor)
    : weekDatesFrom(weekCursor);
  return dates.map((day) => ymd(day));
}

export function eligibleDays(dates: string[], today: string): string[] {
  return dates.filter((date) => date <= today);
}

export function countRecorded(
  dates: string[],
  index: RecordIndex,
  mode: OutfitTab,
  today: string
): number {
  return eligibleDays(dates, today).filter((date) =>
    dayRecorded(recordFor(index, date, mode), mode)
  ).length;
}

function pickTop(
  counts: Map<string, { name: string; count: number; last: number }>
): { name: string; count: number } | null {
  let best: { name: string; count: number; last: number } | null = null;
  for (const entry of Array.from(counts.values())) {
    if (
      !best ||
      entry.count > best.count ||
      (entry.count === best.count && entry.last > best.last)
    ) {
      best = entry;
    }
  }
  return best ? { name: best.name, count: best.count } : null;
}

export function periodSummary(
  dates: string[],
  index: RecordIndex,
  mode: OutfitTab,
  today: string
): PeriodSummary {
  const itemCounts = new Map<
    string,
    { name: string; count: number; last: number }
  >();
  const brandCounts = new Map<
    string,
    { name: string; count: number; last: number }
  >();
  const photoDays: PhotoDay[] = [];
  let recordedDays = 0;
  let seq = 0;

  eligibleDays(dates, today).forEach((date) => {
    const record = recordFor(index, date, mode);
    if (!dayRecorded(record, mode)) return;
    recordedDays += 1;
    seq += 1;
    const photo = dayPhoto(record, mode);
    if (photo) photoDays.push({ date, photo });
    dayItems(record, mode).forEach((item) => {
      const key = String(item.id || itemLabel(item));
      const current = itemCounts.get(key);
      if (current) {
        current.count += 1;
        current.last = seq;
      } else {
        itemCounts.set(key, {
          name: itemLabel(item),
          count: 1,
          last: seq,
        });
      }
      const brand = (item.brand || "").trim();
      if (!brand) return;
      const brandCurrent = brandCounts.get(brand);
      if (brandCurrent) {
        brandCurrent.count += 1;
        brandCurrent.last = seq;
      } else {
        brandCounts.set(brand, { name: brand, count: 1, last: seq });
      }
    });
  });

  return {
    recordedDays,
    photoDays,
    topItem: pickTop(itemCounts),
    topBrand: pickTop(brandCounts),
  };
}

export function streakCount(
  index: RecordIndex,
  mode: OutfitTab,
  today: string
): number {
  let cursor = parseYmd(today) ?? new Date();
  if (!dayRecorded(recordFor(index, today, mode), mode)) {
    cursor = addDays(cursor, -1);
  }
  let count = 0;
  while (count < 366) {
    const date = ymd(cursor);
    if (!dayRecorded(recordFor(index, date, mode), mode)) break;
    count += 1;
    cursor = addDays(cursor, -1);
  }
  return count;
}

export function startOfSelectedWeek(date: string): Date {
  return startOfWeek(parseYmd(date) ?? new Date());
}

export function nearestSelectable(
  dates: string[],
  target: string,
  today: string
): string | null {
  const options = dates.filter((date) => date <= today);
  if (options.length === 0) return null;
  const targetDate = parseYmd(target) ?? new Date();
  let best = options[0];
  let bestDiff = Infinity;
  options.forEach((date) => {
    const parsed = parseYmd(date);
    if (!parsed) return;
    const diff = Math.abs(parsed.getTime() - targetDate.getTime());
    if (diff < bestDiff) {
      best = date;
      bestDiff = diff;
    }
  });
  return best;
}
