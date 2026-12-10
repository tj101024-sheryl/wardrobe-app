export type LayoutRatio = "4/5" | "1/1" | "4/3";

export type OutfitLayout = {
  id: string;
  areas: string;
  ratio: LayoutRatio;
};

export const LAYOUTS: OutfitLayout[] = [
  { id: "1A", areas: "a", ratio: "4/5" },
  { id: "1B", areas: "a", ratio: "1/1" },
  { id: "2A", areas: "ab", ratio: "4/5" },
  { id: "2B", areas: "a/b", ratio: "4/5" },
  { id: "2C", areas: "aab", ratio: "4/3" },
  { id: "3A", areas: "aab/aac", ratio: "1/1" },
  { id: "3B", areas: "aa/bc", ratio: "4/5" },
  { id: "3C", areas: "abc", ratio: "4/3" },
  { id: "3D", areas: "a/b/c", ratio: "4/5" },
  { id: "3E", areas: "baa/caa", ratio: "1/1" },
  { id: "4A", areas: "ab/cd", ratio: "1/1" },
  { id: "4B", areas: "aaa/bcd", ratio: "4/5" },
  { id: "4C", areas: "aab/aac/aad", ratio: "1/1" },
  { id: "4D", areas: "ab/ac/dc", ratio: "4/5" },
  { id: "5A", areas: "aaabbb/ccddee", ratio: "1/1" },
  { id: "5B", areas: "aab/aac/dee", ratio: "1/1" },
  { id: "5C", areas: "abc/dbe", ratio: "1/1" },
  { id: "5D", areas: "aa/bc/de", ratio: "4/5" },
  { id: "6A", areas: "ab/cd/ef", ratio: "4/5" },
  { id: "6B", areas: "abc/def", ratio: "4/3" },
  { id: "6C", areas: "aab/aac/def", ratio: "1/1" },
  { id: "6D", areas: "aabb/cdef", ratio: "1/1" },
  { id: "7A", areas: "aab/aac/def/ggg", ratio: "4/5" },
  { id: "7B", areas: "aaaaaa/bbccdd/eeffgg", ratio: "1/1" },
  { id: "7C", areas: "abc/ade/fge", ratio: "1/1" },
  { id: "8A", areas: "ab/cd/ef/gh", ratio: "4/5" },
  { id: "8B", areas: "aab/aac/def/ghh", ratio: "4/5" },
  { id: "8C", areas: "aaabbb/ccddee/ffgghh", ratio: "1/1" },
  { id: "9A", areas: "abc/def/ghi", ratio: "1/1" },
  { id: "9B", areas: "aab/aac/def/ghi", ratio: "4/5" },
  { id: "9C", areas: "abc/dde/ddf/ghi", ratio: "4/5" },
];

export const RATIO_VALUE: Record<LayoutRatio, number> = {
  "4/5": 4 / 5,
  "1/1": 1,
  "4/3": 4 / 3,
};

export type GridCell = {
  key: string;
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
};

export type ParsedGrid = {
  rows: number;
  cols: number;
  cells: GridCell[];
};

const GRID_CACHE = new Map<string, ParsedGrid>();

export function parseGrid(areas: string): ParsedGrid {
  const cached = GRID_CACHE.get(areas);
  if (cached) return cached;
  const rows = areas.split("/");
  const cols = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const letters: string[] = [];
  rows.forEach((row) => {
    row.split("").forEach((letter) => {
      if (!letters.includes(letter)) letters.push(letter);
    });
  });
  letters.sort();
  const cells = letters.map((letter) => {
    let minRow = rows.length;
    let maxRow = -1;
    let minCol = cols;
    let maxCol = -1;
    rows.forEach((row, rowIndex) => {
      row.split("").forEach((value, colIndex) => {
        if (value !== letter) return;
        minRow = Math.min(minRow, rowIndex);
        maxRow = Math.max(maxRow, rowIndex);
        minCol = Math.min(minCol, colIndex);
        maxCol = Math.max(maxCol, colIndex);
      });
    });
    return {
      key: letter,
      row: minRow,
      col: minCol,
      rowSpan: maxRow - minRow + 1,
      colSpan: maxCol - minCol + 1,
    };
  });
  const parsed = { rows: rows.length, cols, cells };
  GRID_CACHE.set(areas, parsed);
  return parsed;
}

export function layoutById(id: string | null | undefined) {
  if (!id) return null;
  return LAYOUTS.find((layout) => layout.id === id) ?? null;
}

export function layoutsForCount(count: number) {
  return LAYOUTS.filter((layout) => Number(layout.id[0]) === count);
}

export function defaultLayoutId(count: number) {
  return layoutsForCount(count)[0]?.id ?? "";
}

export function resolveLayout(
  id: string | null | undefined,
  count: number
): OutfitLayout {
  const layout = layoutById(id);
  if (layout && Number(layout.id[0]) === count) return layout;
  const fallback = layoutById(defaultLayoutId(count));
  return fallback ?? LAYOUTS[0];
}

export function gridTemplateAreas(areas: string) {
  return areas
    .split("/")
    .map((row) => `"${row.split("").join(" ")}"`)
    .join(" ");
}
