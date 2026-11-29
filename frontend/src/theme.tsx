import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { http } from "./api";
import { useAuth } from "./auth";

export type ThemeMode = "light" | "dark" | "system";
export type AccentKey =
  | "black"
  | "gold"
  | "pink"
  | "blue"
  | "green"
  | "purple";

export type ThemeColors = {
  bg: string;
  bgElevated: string;
  card: string;
  text: string;
  sub: string;
  faint: string;
  border: string;
  divider: string;
  primary: string;
  primarySoft: string;
  accent: string;
  accentSoft: string;
  danger: string;
  chip: string;
  chipActive: string;
  overlay: string;
};

const LIGHT_BASE: ThemeColors = {
  bg: "#faf9f7",
  bgElevated: "#ffffff",
  card: "#ffffff",
  text: "#1a1a1a",
  sub: "#8a8a8f",
  faint: "#b5b5ba",
  border: "#ececea",
  divider: "#f2f1ef",
  primary: "#1a1a1a",
  primarySoft: "#f0efec",
  accent: "#c9a227",
  accentSoft: "#f7f0d8",
  danger: "#d64545",
  chip: "#f3f2ef",
  chipActive: "#1a1a1a",
  overlay: "rgba(0,0,0,0.45)",
};

const DARK_BASE: ThemeColors = {
  bg: "#101011",
  bgElevated: "#18181a",
  card: "#1c1c1f",
  text: "#f4f1ea",
  sub: "#a7a7ae",
  faint: "#74747c",
  border: "#2d2d31",
  divider: "#242427",
  primary: "#3a3a3e",
  primarySoft: "#29292c",
  accent: "#d4af37",
  accentSoft: "#3a3117",
  danger: "#ff6b6b",
  chip: "#26262a",
  chipActive: "#3a3a3e",
  overlay: "rgba(0,0,0,0.62)",
};

export const ACCENT_OPTIONS: {
  key: AccentKey;
  label: string;
  hex: string;
}[] = [
  { key: "black", label: "黑", hex: "#1a1a1a" },
  { key: "gold", label: "金", hex: "#b08d1f" },
  { key: "pink", label: "粉", hex: "#c25b76" },
  { key: "blue", label: "藍", hex: "#3f6fa8" },
  { key: "green", label: "綠", hex: "#4f7d54" },
  { key: "purple", label: "紫", hex: "#6b5aa6" },
];

const ACCENTS: Record<
  AccentKey,
  {
    light: Pick<ThemeColors, "primary" | "primarySoft" | "accent" | "accentSoft">;
    dark: Pick<ThemeColors, "primary" | "primarySoft" | "accent" | "accentSoft">;
  }
> = {
  black: {
    light: {
      primary: "#1a1a1a",
      primarySoft: "#f0efec",
      accent: "#c9a227",
      accentSoft: "#f7f0d8",
    },
    dark: {
      primary: "#3a3a3e",
      primarySoft: "#29292c",
      accent: "#d4af37",
      accentSoft: "#3a3117",
    },
  },
  gold: {
    light: {
      primary: "#9c7c1c",
      primarySoft: "#f7f0d8",
      accent: "#9c7c1c",
      accentSoft: "#f7f0d8",
    },
    dark: {
      primary: "#b08d1f",
      primarySoft: "#3a3117",
      accent: "#d4af37",
      accentSoft: "#3a3117",
    },
  },
  pink: {
    light: {
      primary: "#c25b76",
      primarySoft: "#fbeff2",
      accent: "#c25b76",
      accentSoft: "#fbeff2",
    },
    dark: {
      primary: "#b84f69",
      primarySoft: "#3a2530",
      accent: "#d77a92",
      accentSoft: "#3a2530",
    },
  },
  blue: {
    light: {
      primary: "#3f6fa8",
      primarySoft: "#eef4fb",
      accent: "#3f6fa8",
      accentSoft: "#eef4fb",
    },
    dark: {
      primary: "#4b7fb5",
      primarySoft: "#1e2c3c",
      accent: "#6f9fd0",
      accentSoft: "#1e2c3c",
    },
  },
  green: {
    light: {
      primary: "#4f7d54",
      primarySoft: "#eff6ee",
      accent: "#4f7d54",
      accentSoft: "#eff6ee",
    },
    dark: {
      primary: "#5b8c61",
      primarySoft: "#223326",
      accent: "#7fae84",
      accentSoft: "#223326",
    },
  },
  purple: {
    light: {
      primary: "#6b5aa6",
      primarySoft: "#f3f0fb",
      accent: "#6b5aa6",
      accentSoft: "#f3f0fb",
    },
    dark: {
      primary: "#7a68b8",
      primarySoft: "#2c2742",
      accent: "#9b8bd0",
      accentSoft: "#2c2742",
    },
  },
};

export function buildColors(
  mode: "light" | "dark",
  accent: AccentKey
): ThemeColors {
  const base = mode === "dark" ? DARK_BASE : LIGHT_BASE;
  const palette = ACCENTS[accent]?.[mode] ?? ACCENTS.black[mode];
  return {
    ...base,
    ...palette,
    chipActive: palette.primary,
  };
}

let currentColors = buildColors("light", "black");
const styleListeners = new Set<(colors: ThemeColors) => void>();

function setCurrentColors(next: ThemeColors) {
  currentColors = next;
  styleListeners.forEach((listener) => listener(next));
}

/** 讀取目前主題的顏色；在元件 render 或 StyleSheet 使用。 */
export const colors = new Proxy({} as ThemeColors, {
  get: (_target, prop: string) => currentColors[prop as keyof ThemeColors],
});

/**
 * 把 StyleSheet.create 包成可隨主題重建的 proxy。
 * 使用方式：const styles = themedStyles((colors) => StyleSheet.create({...}));
 */
export function themedStyles<T extends object>(
  factory: (colors: ThemeColors) => T
): T {
  let value = factory(currentColors);
  styleListeners.add((next) => {
    value = factory(next);
  });
  return new Proxy({} as T, {
    get: (_target, prop: string | symbol) => (value as any)[prop],
  });
}

type ThemeContextValue = {
  mode: ThemeMode;
  accent: AccentKey;
  effectiveMode: "light" | "dark";
  colors: ThemeColors;
  setMode: (mode: ThemeMode) => void;
  setAccent: (accent: AccentKey) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);
const THEME_KEY = "wardrobe_theme";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const { user, loading: authLoading } = useAuth();
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [accent, setAccentState] = useState<AccentKey>("black");
  const dirtyRef = useRef(false);

  const effectiveMode: "light" | "dark" =
    mode === "system" ? (system === "dark" ? "dark" : "light") : mode;

  const palette = useMemo(() => {
    const next = buildColors(effectiveMode, accent);
    setCurrentColors(next);
    return next;
  }, [effectiveMode, accent]);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(THEME_KEY);
        if (raw && !dirtyRef.current) {
          const saved = JSON.parse(raw) as {
            mode?: ThemeMode;
            accent?: AccentKey;
          };
          if (saved.mode) setModeState(saved.mode);
          if (saved.accent) setAccentState(saved.accent);
        }
      } catch {
        // 讀不到本機主題時使用預設
      }
    })();
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    let alive = true;
    (async () => {
      try {
        const prefs = await http.get<{
          theme_mode?: ThemeMode;
          accent_color?: AccentKey;
        }>("/api/preferences");
        if (!alive || dirtyRef.current) return;
        if (prefs.theme_mode) setModeState(prefs.theme_mode);
        if (prefs.accent_color) setAccentState(prefs.accent_color);
      } catch {
        // 未登入或離線時保留本機主題
      }
    })();
    return () => {
      alive = false;
    };
  }, [authLoading, user]);

  function persist(nextMode: ThemeMode, nextAccent: AccentKey) {
    void AsyncStorage.setItem(
      THEME_KEY,
      JSON.stringify({ mode: nextMode, accent: nextAccent })
    ).catch(() => {});
    void http
      .patch("/api/preferences", {
        theme_mode: nextMode,
        accent_color: nextAccent,
      })
      .catch(() => {});
  }

  function setMode(next: ThemeMode) {
    dirtyRef.current = true;
    setModeState(next);
    persist(next, accent);
  }

  function setAccent(next: AccentKey) {
    dirtyRef.current = true;
    setAccentState(next);
    persist(mode, next);
  }

  const value: ThemeContextValue = {
    mode,
    accent,
    effectiveMode,
    colors: palette,
    setMode,
    setAccent,
  };

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme 必須在 ThemeProvider 內");
  }
  return ctx;
}

/** 讓螢幕在主題切換時重新 render；styles/colors 會自動指向新主題。 */
export function useThemeRefresh(): ThemeContextValue {
  return useTheme();
}

export const spacing = (n: number) => n * 8;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  full: 999,
};

export const shadow = {
  card: {
    shadowColor: "#1a1a1a",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  raised: {
    shadowColor: "#1a1a1a",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
  },
  soft: {
    shadowColor: "#1a1a1a",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
};

export const type = {
  display: { fontSize: 30, fontWeight: "800" as const, letterSpacing: -0.5 },
  title: { fontSize: 22, fontWeight: "800" as const, letterSpacing: -0.3 },
  heading: { fontSize: 17, fontWeight: "700" as const },
  body: { fontSize: 15, fontWeight: "400" as const },
  label: { fontSize: 13, fontWeight: "600" as const },
  caption: { fontSize: 12, fontWeight: "400" as const },
};
