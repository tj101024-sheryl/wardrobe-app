import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { http } from "./api";
import { useAuth } from "./auth";
import {
  ContentCategory,
  Outfit,
  OutfitTab,
  Preferences,
  ServerCategory,
} from "./types";

export type GroupKey = "category" | "season" | "occasion" | "weather" | "style";

export const FILTER_GROUPS: GroupKey[] = [
  "category",
  "season",
  "occasion",
  "weather",
  "style",
];
export const RECORD_GROUPS: GroupKey[] = [
  "style",
  "occasion",
  "season",
  "weather",
];
export const GROUP_LABEL: Record<GroupKey, string> = {
  category: "單品分類",
  season: "季節",
  occasion: "場合",
  weather: "天氣",
  style: "風格",
};

export type Selection = Record<GroupKey, string[]>;

export const EMPTY_SELECTION: Selection = {
  category: [],
  season: [],
  occasion: [],
  weather: [],
  style: [],
};

export function selectionCount(selection: Selection) {
  return Object.values(selection).reduce((sum, list) => sum + list.length, 0);
}

export function hasSelection(selection: Selection) {
  return selectionCount(selection) > 0;
}

export function categoryKey(row: ContentCategory) {
  return row.key || row.name;
}

export function categoryLabel(
  categories: ContentCategory[],
  key: string
): string {
  return categories.find((row) => categoryKey(row) === key)?.name ?? key;
}

const LEGACY_STYLE_KEYS: Record<string, string> = {
  japanese: "style:japanese",
  korean: "style:korean",
  western: "style:western",
  natural: "style:natural",
  special: "style:individual",
  street: "style:street",
  minimal: "style:minimal",
  sweet: "style:sweet",
  sporty: "style:sport",
  casual: "style:casual",
};

/** 舊資料存的是名稱，新資料存固定 key；兩種都要能比對。 */
export function keysFor(
  kind: ContentCategory["kind"],
  values: string[] | undefined,
  categories: ContentCategory[]
): string[] {
  const byName = new Map(
    categories
      .filter((row) => row.kind === kind)
      .map((row) => [row.name, categoryKey(row)])
  );
  return Array.from(
    new Set(
      (values ?? [])
        .filter(Boolean)
        .map(
          (value) =>
            byName.get(value) ??
            (kind === "style" ? LEGACY_STYLE_KEYS[value] : undefined) ??
            value
        )
    )
  );
}

export function recordKeys(
  record: Outfit | null | undefined,
  kind: "style" | "occasion" | "season" | "weather"
): string[] {
  if (!record) return [];
  if (kind === "style") {
    return (record.styles ?? []).filter(Boolean) as string[];
  }
  if (kind === "occasion") {
    return (
      (record.occasions?.length
        ? record.occasions
        : record.occasion
        ? [record.occasion]
        : []) ?? []
    ).filter(Boolean);
  }
  if (kind === "season") {
    return (
      (record.seasons?.length
        ? record.seasons
        : record.season
        ? [record.season]
        : []) ?? []
    ).filter(Boolean);
  }
  return (
    (record.weather_tags?.length
      ? record.weather_tags
      : record.weather_tag
      ? [record.weather_tag]
      : []) ?? []
  ).filter(Boolean);
}

/** 天氣選項：內建冷／熱由氣溫與使用者界線即時算出。 */
export function weatherKeysForDay(
  record: Outfit | null | undefined,
  coldMax: number,
  hotMin: number
): string[] {
  const keys = new Set(recordKeys(record, "weather"));
  if (record?.temp_c != null) {
    if (record.temp_c <= coldMax) keys.add("weather:cold");
    if (record.temp_c >= hotMin) keys.add("weather:hot");
  }
  return Array.from(keys);
}

function branchKeys(
  wardrobeCategories: ServerCategory[],
  key: string
): Set<string> {
  const keys = new Set<string>([key]);
  const row = wardrobeCategories.find((item) => item.key === key);
  if (!row) return keys;
  const queue = [row.id];
  while (queue.length > 0) {
    const parent = queue.pop() as number;
    wardrobeCategories
      .filter((item) => item.parent_id === parent)
      .forEach((child) => {
        keys.add(child.key);
        queue.push(child.id);
      });
  }
  return keys;
}

export function matchesSelection(
  record: Outfit,
  side: OutfitTab,
  selection: Selection,
  categories: ContentCategory[],
  wardrobeCategories: ServerCategory[],
  coldMax: number,
  hotMin: number
): boolean {
  const items = (
    side === "outfit"
      ? record.items.map((row) => row.item)
      : record.products.map((row) => row.item)
  );
  const dayStyle = keysFor("style", recordKeys(record, "style"), categories);
  const dayOccasion = keysFor(
    "occasion",
    recordKeys(record, "occasion"),
    categories
  );
  const daySeason = keysFor("season", recordKeys(record, "season"), categories);
  const dayWeather = keysFor(
    "weather",
    weatherKeysForDay(record, coldMax, hotMin),
    categories
  );

  const label = (key: string) => categoryLabel(categories, key);

  const categoryMatch = selection.category.every((key) => {
    const branch = branchKeys(wardrobeCategories, key);
    return items.some((item) => branch.has(item.category));
  });
  if (!categoryMatch) return false;

  const check = (
    keys: string[],
    values: string[],
    itemValue: (item: (typeof items)[number]) => string
  ) =>
    values.every((key) => {
      const name = label(key);
      return (
        keys.includes(key) ||
        keys.some((value) => categoryLabel(categories, value) === name) ||
        items.some(
          (item) => itemValue(item) === name || itemValue(item) === key
        )
      );
    });

  return (
    check(dayStyle, selection.style, (item) => item.style) &&
    check(dayOccasion, selection.occasion, (item) => item.occasion) &&
    check(daySeason, selection.season, (item) => item.season) &&
    check(dayWeather, selection.weather, (item) => item.weather)
  );
}

export type FilterResults = {
  outfit: Outfit[];
  makeup: Outfit[];
  total: number;
};

export function filterRecords(
  records: Outfit[],
  selection: Selection,
  categories: ContentCategory[],
  wardrobeCategories: ServerCategory[],
  coldMax: number,
  hotMin: number
): FilterResults {
  if (!hasSelection(selection)) {
    return { outfit: [], makeup: [], total: 0 };
  }
  const sorted = [...records].sort((a, b) =>
    a.date === b.date ? b.id - a.id : a.date < b.date ? 1 : -1
  );
  const outfit: Outfit[] = [];
  const makeup: Outfit[] = [];
  sorted.forEach((record) => {
    const outfitSide =
      record.items.length > 0 || !!record.photo_url;
    const makeupSide =
      record.products.length > 0 || !!record.makeup_photo_url;
    if (
      outfitSide &&
      matchesSelection(
        record,
        "outfit",
        selection,
        categories,
        wardrobeCategories,
        coldMax,
        hotMin
      )
    ) {
      outfit.push(record);
    }
    if (
      makeupSide &&
      matchesSelection(
        record,
        "makeup",
        selection,
        categories,
        wardrobeCategories,
        coldMax,
        hotMin
      )
    ) {
      makeup.push(record);
    }
  });
  return { outfit, makeup, total: outfit.length + makeup.length };
}

type ClassificationContextValue = {
  categories: ContentCategory[];
  reloadCategories: () => Promise<void>;
  preferences: Preferences | null;
  reloadPreferences: () => Promise<void>;
  filter: Selection;
  lastTouched: GroupKey | null;
  setFilterValue: (group: GroupKey, key: string, multi?: boolean) => void;
  applyFilter: (next: Selection) => void;
  removeFilterValue: (group: GroupKey, key: string) => void;
  clearFilter: () => void;
  resetFilter: () => void;
};

const ClassificationContext = createContext<ClassificationContextValue | null>(
  null
);

export function ClassificationProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user } = useAuth();
  const [categories, setCategories] = useState<ContentCategory[]>([]);
  const [preferences, setPreferences] = useState<Preferences | null>(null);
  const [filter, setFilter] = useState<Selection>(EMPTY_SELECTION);
  const [lastTouched, setLastTouched] = useState<GroupKey | null>(null);

  const reloadCategories = useCallback(async () => {
    try {
      setCategories(
        await http.get<ContentCategory[]>("/api/content-categories")
      );
    } catch {
      // 後端離線時保留現有分類
    }
  }, []);

  const reloadPreferences = useCallback(async () => {
    try {
      setPreferences(await http.get<Preferences>("/api/preferences"));
    } catch {
      // 讀不到偏好時使用預設界線
    }
  }, []);

  useEffect(() => {
    // 等登入狀態還原（token 設定好）後再抓，避免重新整理時先送出不帶 token 的 401。
    if (!user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reloadCategories();
    void reloadPreferences();
  }, [user, reloadCategories, reloadPreferences]);

  const setFilterValue = useCallback(
    (group: GroupKey, key: string, multi = false) => {
      setLastTouched(group);
      setFilter((current) => {
        const values = current[group];
        const active = values.includes(key);
        if (multi) {
          return {
            ...current,
            [group]: active
              ? values.filter((value) => value !== key)
              : [...values, key],
          };
        }
        return {
          ...current,
          [group]: active ? [] : [key],
        };
      });
    },
    []
  );

  const applyFilter = useCallback((next: Selection) => {
    setFilter(next);
    setLastTouched(null);
  }, []);

  const removeFilterValue = useCallback((group: GroupKey, key: string) => {
    setFilter((current) => ({
      ...current,
      [group]: current[group].filter((value) => value !== key),
    }));
  }, []);

  const clearFilter = useCallback(() => {
    setFilter(EMPTY_SELECTION);
    setLastTouched(null);
  }, []);

  const resetFilter = useCallback(() => {
    setFilter(EMPTY_SELECTION);
    setLastTouched(null);
  }, []);

  const value = useMemo(
    () => ({
      categories,
      reloadCategories,
      preferences,
      reloadPreferences,
      filter,
      lastTouched,
      setFilterValue,
      applyFilter,
      removeFilterValue,
      clearFilter,
      resetFilter,
    }),
    [
      categories,
      reloadCategories,
      preferences,
      reloadPreferences,
      filter,
      lastTouched,
      setFilterValue,
      applyFilter,
      removeFilterValue,
      clearFilter,
      resetFilter,
    ]
  );

  return (
    <ClassificationContext.Provider value={value}>
      {children}
    </ClassificationContext.Provider>
  );
}

export function useClassification() {
  const value = useContext(ClassificationContext);
  if (!value) {
    throw new Error("useClassification 必須包在 ClassificationProvider 內");
  }
  return value;
}

export function useColdHot() {
  const { preferences } = useClassification();
  return {
    coldMax: preferences?.cold_max_c ?? 15,
    hotMin: preferences?.hot_min_c ?? 28,
  };
}
