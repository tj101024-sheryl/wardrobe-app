import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { fullUrl } from "./types";

const memory = new Map<string, string>();
const STORAGE_PREFIX = "wardrobe-photo-color:";

function cached(path: string): string | null {
  const hit = memory.get(path);
  if (hit) return hit;
  if (Platform.OS !== "web" || typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(STORAGE_PREFIX + path);
    if (stored) {
      memory.set(path, stored);
      return stored;
    }
  } catch {
    // 無痕模式或瀏覽器封鎖 localStorage 時忽略
  }
  return null;
}

function remember(path: string, hex: string) {
  memory.set(path, hex);
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_PREFIX + path, hex);
  } catch {
    // 快取失敗不影響顯示
  }
}

function toHex(value: number): string {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, "0");
}

/** 從照片抽主色；只在 web 用 canvas，原生回傳 null 由呼叫端後備。 */
async function extractColor(url: string): Promise<string | null> {
  if (Platform.OS !== "web" || typeof document === "undefined") return null;
  return new Promise((resolve) => {
    const image = new window.Image();
    image.crossOrigin = "anonymous";
    image.onload = () => {
      try {
        const size = 28;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(image, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        const buckets = new Map<
          number,
          { r: number; g: number; b: number; n: number; score: number }
        >();
        let fallback = { r: 0, g: 0, b: 0, n: 0 };
        for (let i = 0; i < data.length; i += 4) {
          const a = data[i + 3];
          if (a < 180) continue;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          fallback.r += r;
          fallback.g += g;
          fallback.b += b;
          fallback.n += 1;
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const lum = (r + g + b) / 3;
          // 近白通常是背景，不列入主色
          if (lum > 242) continue;
          const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
          const weight = 1 + (max - min) / 160;
          const bucket = buckets.get(key);
          if (bucket) {
            bucket.r += r;
            bucket.g += g;
            bucket.b += b;
            bucket.n += 1;
            bucket.score += weight;
          } else {
            buckets.set(key, { r, g, b, n: 1, score: weight });
          }
        }
        let best: { r: number; g: number; b: number; n: number; score: number } | null =
          null;
        buckets.forEach((bucket) => {
          if (!best || bucket.score > best.score) best = bucket;
        });
        if (best) {
          const chosen = best as {
            r: number;
            g: number;
            b: number;
            n: number;
            score: number;
          };
          resolve(
            `#${toHex(chosen.r / chosen.n)}${toHex(
              chosen.g / chosen.n
            )}${toHex(chosen.b / chosen.n)}`
          );
          return;
        }
        if (fallback.n > 0) {
          resolve(
            `#${toHex(fallback.r / fallback.n)}${toHex(
              fallback.g / fallback.n
            )}${toHex(fallback.b / fallback.n)}`
          );
          return;
        }
        resolve(null);
      } catch {
        resolve(null);
      }
    };
    image.onerror = () => resolve(null);
    image.src = url;
  });
}

/**
 * 回傳 photo path → hex 的對照表。顏色存在 localStorage，
 * 同一張照片只解析一次。
 */
export function usePhotoColors(paths: string[]): Record<string, string> {
  const key = paths.filter(Boolean).join("|");
  const [colors, setColors] = useState<Record<string, string>>({});

  useEffect(() => {
    const list = key ? key.split("|") : [];
    if (list.length === 0) return;
    let alive = true;
    (async () => {
      const ready: Record<string, string> = {};
      await Promise.all(
        list.map(async (path) => {
          const hit = cached(path);
          if (hit) {
            ready[path] = hit;
            return;
          }
          const hex = await extractColor(fullUrl(path));
          if (hex) {
            remember(path, hex);
            ready[path] = hex;
          }
        })
      );
      if (!alive || Object.keys(ready).length === 0) return;
      setColors((prev) => {
        let changed = false;
        Object.keys(ready).forEach((path) => {
          if (prev[path] !== ready[path]) changed = true;
        });
        return changed ? { ...prev, ...ready } : prev;
      });
    })();
    return () => {
      alive = false;
    };
  }, [key]);

  return colors;
}
