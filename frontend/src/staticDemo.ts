/**
 * 純靜態示範版（Cloudflare Pages 用）。
 *
 * `EXPO_PUBLIC_STATIC_DEMO=true` 建置時，所有 /api 請求都會改走這裡：
 * 不呼叫後端，資料存在瀏覽器 localStorage，第一次開啟時載入內建示範資料。
 */

export const STATIC_DEMO = process.env.EXPO_PUBLIC_STATIC_DEMO === "true";

const STORAGE_KEY = "ootd-static-demo-v2";

// 用 any 降低型別推論深度（這份檔案有大量 JSON 形狀，深推論會讓 tsc 爆堆疊）
type Store = any;

let seedData: any = null;
let store: Store | null = null;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** 示範資料放在 public/demo/snapshot.json，第一次開啟時抓一次。 */
async function snapshot(): Promise<any> {
  if (seedData) return seedData;
  const res = await fetch("/demo/snapshot.json");
  if (!res.ok) throw new Error("無法載入示範資料");
  seedData = await res.json();
  return seedData;
}

async function buildSeed(): Promise<Store> {
  const base = clone(await snapshot());
  return {
    ...base,
    version: 1,
    itemSeq: Math.max(0, ...(base.items ?? []).map((i: any) => i.id)) + 1,
    outfitSeq: Math.max(0, ...(base.outfits ?? []).map((o: any) => o.id)) + 1,
    inspirationSeq:
      Math.max(0, ...(base.inspiration ?? []).map((i: any) => i.id)) + 1,
  };
}

async function ensureStore(): Promise<Store> {
  if (store) return store;
  try {
    if (typeof localStorage !== "undefined") {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Store;
        // 舊版示範資料的靈感封面指向後端 API；靜態版改成本地圖檔。
        for (const item of parsed.inspiration ?? []) {
          const match =
            typeof item.cover_url === "string"
              ? /^\/api\/inspiration\/(\d+)\/cover/.exec(item.cover_url)
              : null;
          if (match) item.cover_url = `/demo/demo_insp_${match[1]}.png`;
        }
        store = parsed;
        return store;
      }
    }
  } catch {
    // 壞掉就重建
  }
  store = await buildSeed();
  save();
  return store;
}

function save(): void {
  if (!store) return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // 超過配額就算了，至少當前畫面可用
  }
}

export async function resetStaticDemo(): Promise<void> {
  store = await buildSeed();
  save();
}

/** 示範版：直接把登入狀態視為已完成。 */
export function hasStaticSession(): boolean {
  return true;
}

class StaticError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function fail(status: number, message: string): never {
  throw new StaticError(status, message);
}

function notSupported(): never {
  fail(501, "示範版不支援此功能");
}

function dataUrl(file: File, max = 900): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const scale = Math.min(1, max / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      image.onerror = () => reject(new StaticError(400, "無法讀取圖片"));
      image.src = String(reader.result);
    };
    reader.onerror = () => reject(new StaticError(400, "無法讀取檔案"));
    reader.readAsDataURL(file);
  });
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/* ----------------------------------------------------------- 路由 */

export async function staticApi<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const url = new URL(path, "https://static.local");
  const route = url.pathname;
  const q = url.searchParams;
  const store = await ensureStore();

  // --- 認證
  if (route === "/api/auth/me" && method === "GET") {
    return store.me as T;
  }
  if (route === "/api/auth/me/avatar" && method === "POST") {
    const form = init.body as FormData;
    const file = form?.get?.("file");
    if (!(file instanceof File)) fail(400, "沒有收到檔案");
    store.me.avatar_url = await dataUrl(file as File, 512);
    save();
    return store.me as T;
  }
  if (route === "/api/auth/me/avatar" && method === "DELETE") {
    store.me.avatar_url = null;
    save();
    return store.me as T;
  }
  if (route === "/api/auth/me/password" && method === "POST") {
    return { ok: true } as T;
  }
  if (route === "/api/auth/me" && method === "PATCH") {
    const body = JSON.parse(String(init.body || "{}"));
    Object.assign(store.me, body);
    save();
    return store.me as T;
  }
  if (route.startsWith("/api/auth/")) {
    if (method === "POST") return { access_token: "static-demo" } as T;
    return {} as T;
  }

  // --- 偏好
  if (route === "/api/preferences") {
    if (method === "PATCH") {
      Object.assign(store.preferences, JSON.parse(String(init.body || "{}")));
      save();
    }
    return store.preferences as T;
  }

  // --- 分類
  if (route === "/api/categories") {
    const type = q.get("item_type") || "clothes";
    return ((store.categories as any)[type] ?? []) as T;
  }
  if (route.startsWith("/api/categories/")) {
    return {} as T;
  }
  if (route === "/api/content-categories") {
    if (method === "POST") {
      const body = JSON.parse(String(init.body || "{}"));
      const next: any = {
        id: Date.now(),
        kind: body.kind ?? "outfit",
        key: body.key ?? String(Date.now()),
        name: body.name ?? "新分類",
        is_system: false,
        position: store.contentCategories.length,
        used_days: 0,
      };
      (store.contentCategories as any[]).push(next);
      save();
      return next as T;
    }
    if (method === "PATCH" || method === "DELETE") {
      save();
      return {} as T;
    }
    return store.contentCategories as T;
  }
  if (route.startsWith("/api/content-categories/")) {
    save();
    return {} as T;
  }

  // --- 單品
  if (route === "/api/items" && method === "GET") {
    const type = q.get("item_type");
    const category = q.get("category");
    const term = (q.get("q") || "").toLowerCase();
    let rows = store.items as any[];
    if (type && type !== "all") rows = rows.filter((i) => i.item_type === type);
    if (category && category !== "all") {
      rows = rows.filter((i) => i.category === category);
    }
    if (term) {
      rows = rows.filter((i) =>
        [i.name, i.brand, i.shade, i.color, i.efficacy]
          .join(" ")
          .toLowerCase()
          .includes(term)
      );
    }
    return rows as T;
  }

  if (route === "/api/items" && method === "POST") {
    const form = init.body as FormData;
    const data: Record<string, string> = {};
    let image = "";
    if (form && typeof form.forEach === "function") {
      const file = form.get("file");
      for (const [key, value] of form.entries()) {
        if (key === "file") continue;
        data[key] = String(value);
      }
      if (file instanceof File) image = await dataUrl(file);
    }
    const item: any = {
      id: store.itemSeq++,
      name: data.name || "未命名衣物",
      item_type: data.item_type || "clothes",
      category: data.category || "other",
      color: data.color || "",
      color_family: data.color_family || "",
      color_hex: data.color_hex || "",
      season: data.season || "",
      occasion: data.occasion || "",
      weather: data.weather || "",
      style: data.style || "",
      expiry: data.expiry || "",
      opened_on: data.opened_on || "",
      brand: data.brand || "",
      size: data.size || "",
      shade: data.shade || "",
      price: data.price || "",
      length_cm: null,
      efficacy: data.efficacy || "",
      wear_count: 0,
      last_worn_on: "",
      tags: [],
      image_path: image,
      cutout_path: null,
      source_url: data.source_url || null,
      created_at: new Date().toISOString(),
    };
    (store.items as any[]).unshift(item);
    save();
    return item as T;
  }

  if (route.startsWith("/api/items/")) {
    const id = Number(route.split("/").pop());
    const rows = store.items as any[];
    const index = rows.findIndex((i) => i.id === id);
    if (index < 0) fail(404, "找不到項目");
    if (method === "PATCH") {
      Object.assign(rows[index], JSON.parse(String(init.body || "{}")));
      save();
      return rows[index] as T;
    }
    if (method === "DELETE") {
      rows.splice(index, 1);
      for (const outfit of store.outfits as any[]) {
        outfit.items = (outfit.items ?? []).filter(
          (link: any) => link.item_id !== id && link.item?.id !== id
        );
      }
      save();
      return { ok: true } as T;
    }
    return rows[index] as T;
  }

  // --- 穿搭
  if (route === "/api/outfits" && method === "GET") {
    const from = q.get("from");
    const to = q.get("to");
    const limit = Number(q.get("limit") || 300);
    let rows = [...(store.outfits as any[])];
    if (from) rows = rows.filter((o) => o.date >= from);
    if (to) rows = rows.filter((o) => o.date <= to);
    rows.sort((a, b) => (a.date < b.date ? 1 : -1));
    return rows.slice(0, limit) as T;
  }

  if (route === "/api/outfits" && method === "POST") {
    const body = JSON.parse(String(init.body || "{}"));
    const items = (body.items ?? [])
      .map((link: any) => {
        const item = (store.items as any[]).find(
          (i) => i.id === (link.item_id ?? link.id)
        );
        return item
          ? {
              item_id: item.id,
              role: link.role ?? "",
              x: link.x ?? 0,
              y: link.y ?? 0,
              scale: link.scale ?? 1,
              rotation: link.rotation ?? 0,
              z_index: link.z_index ?? 0,
              item,
            }
          : null;
      })
      .filter(Boolean);
    const outfit: any = {
      id: store.outfitSeq++,
      title: body.title ?? "",
      date: body.date || today(),
      status: body.status || "worn",
      notes: body.notes ?? "",
      occasion: body.occasion ?? "",
      audience: body.audience ?? "unisex",
      audiences: body.audiences ?? [],
      content_types: body.content_types ?? [],
      styles: body.styles ?? [],
      level: body.level ?? "beginner",
      body_types: [],
      makeup_looks: body.makeup_looks ?? [],
      skin_types: [],
      hair_lengths: [],
      accessory_kinds: [],
      video_url: null,
      weather: body.weather ?? {},
      layout_mode: body.layout_mode ?? "list",
      topics: body.topics ?? [],
      tags: body.tags ?? [],
      layout_id: body.layout_id ?? "",
      media: [],
      cover_url: null,
      kind: body.kind ?? "record",
      source: "record",
      season: body.season ?? "",
      weather_tag: "",
      occasions: body.occasions ?? [],
      seasons: body.seasons ?? [],
      weather_tags: [],
      temp_c: null,
      weather_confirmed: false,
      is_hidden: false,
      post_id: null,
      canvas_data: body.canvas_data ?? {},
      visibility: "public",
      makeup_visibility: "public",
      photo_url: null,
      makeup_photo_url: null,
      published_at: null,
      created_at: new Date().toISOString(),
      items,
      products: [],
      owner: store.me,
      liked_by_me: false,
      is_owner: true,
      makeup_hidden: false,
      saved_by_me: false,
      like_count: 0,
      comment_count: 0,
    };
    (store.outfits as any[]).unshift(outfit);
    save();
    return outfit as T;
  }

  if (route === "/api/outfits/recent-details") {
    const rows = [...(store.outfits as any[])]
      .filter((o) => o.kind === "record")
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, Number(q.get("limit") || 20));
    return rows as T;
  }
  if (route === "/api/outfits/pending" || route === "/api/outfits/auto-compose") {
    return [] as T;
  }
  if (route.startsWith("/api/outfits/record/")) {
    const date = route.split("/").pop();
    const row = (store.outfits as any[]).find((o) => o.date === date);
    return (row ?? null) as T;
  }
  if (route.startsWith("/api/outfits/")) {
    const id = Number(route.split("/").pop());
    const rows = store.outfits as any[];
    const index = rows.findIndex((o) => o.id === id);
    if (index < 0) fail(404, "找不到紀錄");
    if (method === "PATCH") {
      Object.assign(rows[index], JSON.parse(String(init.body || "{}")));
      save();
      return rows[index] as T;
    }
    if (method === "DELETE") {
      rows.splice(index, 1);
      save();
      return { ok: true } as T;
    }
    return rows[index] as T;
  }

  // --- 妝容配方
  if (route === "/api/makeup/recipes") {
    return store.recipes as T;
  }

  // --- 靈感庫
  if (route === "/api/inspiration" && method === "GET") {
    return store.inspiration as T;
  }
  if (route === "/api/inspiration/feed-map") {
    return (store as any).feedMap as T;
  }
  if (route === "/api/inspiration" && method === "POST") {
    const body = JSON.parse(String(init.body || "{}"));
    const row = {
      id: store.inspirationSeq++,
      source_type: body.source_type ?? "other_link",
      source_url: body.source_url ?? "",
      feed_post_id: null,
      creator_name: "",
      title: body.title ?? "新靈感",
      cover_url: null,
      content_type: body.content_type ?? "image_text",
      note: body.note ?? "",
      status: "saved",
      tags: body.tags ?? [],
      outfit_match_count: 0,
      makeup_match_count: 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    (store.inspiration as any[]).unshift(row);
    save();
    return row as T;
  }
  if (route.startsWith("/api/inspiration/")) {
    save();
    return {} as T;
  }

  // --- 動態 / 洞察
  if (route === "/api/feed") {
    return (store as any).feed as T;
  }
  if (route === "/api/insights") {
    return (store as any).insights as T;
  }

  // --- 個人檔案
  if (route === "/api/profile/body") {
    if (method !== "GET") {
      Object.assign(store.body, JSON.parse(String(init.body || "{}")));
      save();
    }
    return store.body as T;
  }
  if (route === "/api/profile/thermal") {
    if (method !== "GET") {
      Object.assign(store.thermal, JSON.parse(String(init.body || "{}")));
      save();
    }
    return store.thermal as T;
  }
  if (route.startsWith("/api/users/")) {
    const parts = route.split("/").filter(Boolean);
    if (parts[3] === "calendar") return (store as any).calendar as T;
    return (store as any).users as T;
  }

  // --- 顏色牆 / 部位牆 / 天氣
  if (route === "/api/explore/color") {
    const family = q.get("color_family") || "";
    const items = (store.items as any[]).filter(
      (i) => !family || i.color_family === family
    );
    const outfits = (store.outfits as any[]).filter((o) =>
      (o.items ?? []).some(
        (link: any) =>
          (link.item?.color_family ?? "") === family && family !== ""
      )
    );
    return {
      color_family: family,
      matched_family: family,
      match: q.get("match") || "any",
      items,
      outfits,
    } as T;
  }
  if (route === "/api/explore/makeup-parts") {
    const part = q.get("part") || "eye";
    return (((store as any).explore ?? {})[part] ?? []) as T;
  }
  if (route === "/api/weather/day") {
    return (store as any).weather as T;
  }
  if (route.startsWith("/api/weather/")) {
    return [] as T;
  }

  // --- 上傳（圖片轉 data URL 存在本機）
  if (route === "/api/uploads" && method === "POST") {
    const form = init.body as FormData;
    const file = form?.get?.("file");
    if (!(file instanceof File)) fail(400, "沒有收到檔案");
    const image = await dataUrl(file as File);
    return {
      path: image,
      url: image,
      ai_check: {
        verdict: "human",
        score: 0,
        reasons: [],
        frames: 1,
        engine: "static-demo",
      },
    } as T;
  }
  if (route === "/api/uploads/check") {
    return {
      ai_check: {
        verdict: "human",
        score: 0,
        reasons: [],
        frames: 1,
        engine: "static-demo",
      },
    } as T;
  }

  // --- 明確不支援
  if (
    route.startsWith("/api/uploads/") ||
    route.startsWith("/api/cutout") ||
    route.startsWith("/api/scrape") ||
    route.startsWith("/api/data")
  ) {
    notSupported();
  }

  // 其他未知端點：回空陣列，避免畫面整個炸掉
  console.warn("[static-demo] 未實作的端點:", method, route);
  return [] as T;
}

export function staticToken(): string | null {
  return STATIC_DEMO ? "static-demo" : null;
}
