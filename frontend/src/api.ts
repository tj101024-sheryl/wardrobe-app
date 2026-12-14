import { getApiBase } from "./types";
import { STATIC_DEMO, staticApi } from "./staticDemo";

let token: string | null = null;

export function setToken(t: string | null) {
  token = t;
}

export function getToken() {
  return token;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data.detail === "string") return data.detail;
    if (Array.isArray(data.detail)) {
      return data.detail.map((d: any) => d.msg || JSON.stringify(d)).join("; ");
    }
    return JSON.stringify(data);
  } catch {
    return `請求失敗 (${res.status})`;
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function api<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  // 純靜態示範版：完全不連後端，改走瀏覽器本地的資料層。
  if (STATIC_DEMO) return staticApi<T>(path, options);

  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string>),
  };
  const sentToken = token;
  if (sentToken) headers.Authorization = `Bearer ${sentToken}`;
  if (options.body && !(options.body instanceof FormData)) {
    headers["Content-Type"] = headers["Content-Type"] || "application/json";
  }

  let res: Response;
  try {
    res = await fetch(`${getApiBase()}${path}`, { ...options, headers });
  } catch {
    throw new ApiError(0, "無法連線到後端，請確認伺服器已啟動");
  }

  if (!res.ok) {
    // 登入狀態失效（換金鑰、token 過期）→ 清掉本機 token 並回登入頁，
    // 不要讓畫面一直顯示 401 錯誤。登入/註冊端點本身不回跳。
    // 只處理「送出的就是目前這個 token」的請求：重新整理頁面時，
    // 有些請求會在 token 還原前先送出（不帶 Authorization）而拿到 401，
    // 若那時已經還原了新 token，不能因為這種舊回應把登入狀態清掉。
    if (
      res.status === 401 &&
      sentToken &&
      sentToken === token &&
      !path.startsWith("/api/auth/")
    ) {
      setToken(null);
      try {
        const AsyncStorage = (
          await import("@react-native-async-storage/async-storage")
        ).default;
        await AsyncStorage.removeItem("wardrobe_token");
      } catch {
        // 忽略儲存失敗
      }
      if (typeof window !== "undefined" && window.location) {
        if (!window.location.pathname.startsWith("/login")) {
          window.location.href = "/login";
        }
      }
    }
    throw new ApiError(res.status, await parseError(res));
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const http = {
  get: <T>(path: string) => api<T>(path),
  post: <T>(path: string, body?: unknown) =>
    api<T>(path, {
      method: "POST",
      body: body instanceof FormData ? body : JSON.stringify(body ?? {}),
    }),
  patch: <T>(path: string, body: unknown) =>
    api<T>(path, { method: "PATCH", body: JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    api<T>(path, { method: "PUT", body: JSON.stringify(body) }),
  del: <T>(path: string) => api<T>(path, { method: "DELETE" }),
};

/**
 * GET 失敗時若為網路錯誤，稍後再試一次。
 * 適合頁面初次載入，避免手機短暫切換網路時直接顯示紅字。
 */
export async function getWithRetry<T>(
  path: string,
  retries = 1
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await http.get<T>(path);
    } catch (error) {
      lastError = error;
      const isNetwork =
        error instanceof ApiError && error.status === 0;
      if (!isNetwork || attempt === retries) break;
      await wait(800);
    }
  }
  throw lastError;
}

/**
 * 用於「完成穿搭」這類可重複呼叫的寫入：
 * 第一次若遇到暫時斷線，稍等後再試一次；後端以每日唯一 log 防重複。
 */
export async function postWithRetry<T>(
  path: string,
  body?: unknown,
  retries = 1
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await http.post<T>(path, body);
    } catch (error) {
      lastError = error;
      const isNetwork =
        error instanceof ApiError && error.status === 0;
      if (!isNetwork || attempt === retries) break;
      await wait(600);
    }
  }
  throw lastError;
}
