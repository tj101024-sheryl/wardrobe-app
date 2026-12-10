import { Platform, useWindowDimensions } from "react-native";

export const DESKTOP_MIN_WIDTH = 1024;
export const SIDEBAR_WIDTH = 200;
export const CONTENT_MAX_WIDTH = 1280;
export const CONTENT_OUTER_MAX_WIDTH = CONTENT_MAX_WIDTH + 64;
export const MOBILE_MAX_WIDTH = 430;

/**
 * 手機與原生 App 維持原本的窄版；
 * 只有在網頁且視窗夠寬時才切換成側邊欄＋寬版內容。
 * contentWidth 是扣掉桌面內容區左右各 32px 內距後的可用寬度。
 */
export function useResponsive() {
  const { width, height } = useWindowDimensions();
  // 開發預覽用：?preview=desktop / ?preview=mobile 可強制版面，
  // 讓桌機瀏覽器也能在側邊預覽手機版。
  const preview =
    Platform.OS === "web" && typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("preview")
      : null;
  const isDesktop =
    Platform.OS === "web" &&
    (preview === "desktop" ||
      (preview !== "mobile" && width >= DESKTOP_MIN_WIDTH));
  const contentWidth = isDesktop
    ? Math.max(
        Math.min(width - SIDEBAR_WIDTH, CONTENT_OUTER_MAX_WIDTH) - 64,
        360
      )
    : Math.min(width, MOBILE_MAX_WIDTH);
  return { width, height, isDesktop, contentWidth };
}
