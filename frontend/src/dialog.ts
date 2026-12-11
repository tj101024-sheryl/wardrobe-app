import { Alert, Platform } from "react-native";

/**
 * React Native 的 Alert 在網頁版沒有實作按鈕回呼，
 * 所以「刪除確認」這類對話框在瀏覽器上會完全沒反應。
 * 這裡統一包一層：網頁用 window.confirm，原生才用 Alert。
 */

function webConfirm(title: string, message?: string): boolean {
  if (typeof window === "undefined") return false;
  return window.confirm(message ? `${title}\n\n${message}` : title);
}

export function confirmAction(
  title: string,
  message: string,
  confirmLabel = "確定"
): Promise<boolean> {
  if (Platform.OS === "web") {
    return Promise.resolve(webConfirm(title, message));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: "取消", style: "cancel", onPress: () => resolve(false) },
      {
        text: confirmLabel,
        style: "destructive",
        onPress: () => resolve(true),
      },
    ]);
  });
}

/** 兩個選項的提示（例如「繼續上傳／回首頁」）。 */
export function chooseAction(
  title: string,
  message: string | undefined,
  primary: { label: string; onPress: () => void },
  secondary?: { label: string; onPress: () => void }
): void {
  if (Platform.OS === "web") {
    const hint = secondary
      ? `${message ? `${message}\n\n` : ""}按「確定」${primary.label}，按「取消」${secondary.label}`
      : message;
    if (webConfirm(title, hint)) {
      primary.onPress();
    } else {
      secondary?.onPress();
    }
    return;
  }
  Alert.alert(title, message, [
    secondary
      ? { text: secondary.label, style: "cancel", onPress: secondary.onPress }
      : { text: "取消", style: "cancel" },
    { text: primary.label, onPress: primary.onPress },
  ]);
}

/** 純告知（沒有選項）。 */
export function notify(title: string, message?: string): void {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") {
      window.alert(message ? `${title}\n\n${message}` : title);
    }
    return;
  }
  Alert.alert(title, message);
}
