import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { THEME_FAMILY_VALUES, type ThemeFamily } from "@meetstack/contracts";
import { isPublicOrStageRoute } from "../lib/accent-tokens.js";

export type Theme = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";
export type { ThemeFamily };

interface ThemeContextType {
  theme: Theme;
  themeFamily: ThemeFamily;
  systemTheme: ResolvedTheme;
  resolvedTheme: ResolvedTheme;
  resolvedThemeFamily: `${ThemeFamily}-${ResolvedTheme}`;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  setThemeFamily: (family: ThemeFamily) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

function getSystemTheme(): ResolvedTheme {
  if (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function"
  ) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "dark";
}

function isTheme(value: unknown): value is Theme {
  return value === "light" || value === "dark" || value === "system";
}

function isThemeFamily(value: unknown): value is ThemeFamily {
  return (
    typeof value === "string" &&
    (THEME_FAMILY_VALUES as readonly string[]).includes(value)
  );
}

function getInitialAppearance(): { theme: Theme; themeFamily: ThemeFamily } {
  if (typeof window === "undefined") {
    return { theme: "dark", themeFamily: "original" };
  }
  const isPublic = isPublicOrStageRoute(window.location.pathname);
  if (isPublic) {
    return { theme: "dark", themeFamily: "original" };
  }
  try {
    const raw = localStorage.getItem("meetstack_user_prefs");
    const preferences = raw
      ? (JSON.parse(raw) as {
          theme?: unknown;
          themeFamily?: unknown;
        })
      : {};
    const visualRaw = localStorage.getItem("meetstack_workspace_visual");
    const visual = visualRaw
      ? (JSON.parse(visualRaw) as {
          defaultThemeFamily?: unknown;
          defaultAppearanceMode?: unknown;
        })
      : {};
    const legacy = localStorage.getItem("meetstack_theme");
    const theme = isTheme(preferences.theme)
      ? preferences.theme
      : isTheme(legacy)
        ? legacy
        : isTheme(visual.defaultAppearanceMode)
          ? visual.defaultAppearanceMode
          : "dark";
    const themeFamily = isThemeFamily(preferences.themeFamily)
      ? preferences.themeFamily
      : raw && !("themeFamily" in preferences)
        ? "original"
        : isThemeFamily(visual.defaultThemeFamily)
          ? visual.defaultThemeFamily
          : "original";
    return { theme, themeFamily };
  } catch {
    // Fall through to the safe defaults.
  }
  return { theme: "dark", themeFamily: "original" };
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [initial] = useState(getInitialAppearance);
  const [theme, setThemeState] = useState<Theme>(initial.theme);
  const [themeFamily, setThemeFamilyState] = useState<ThemeFamily>(
    initial.themeFamily,
  );
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(getSystemTheme);

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = (event: MediaQueryListEvent) => {
      setSystemTheme(event.matches ? "dark" : "light");
    };
    setSystemTheme(mq.matches ? "dark" : "light");
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, []);

  const resolvedTheme: ResolvedTheme = theme === "system" ? systemTheme : theme;

  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    if (resolvedTheme === "dark") {
      root.classList.add("dark");
      root.classList.remove("light");
    } else {
      root.classList.add("light");
      root.classList.remove("dark");
    }
    root.dataset.themeFamily = themeFamily;
    root.dataset.appearanceMode = theme;
    root.dataset.resolvedTheme = resolvedTheme;
    root.dataset.theme = `${themeFamily}-${resolvedTheme}`;
    root.style.colorScheme = resolvedTheme;
  }, [theme, themeFamily, resolvedTheme]);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const current = prev === "system" ? systemTheme : prev;
      return current === "dark" ? "light" : "dark";
    });
  }, [systemTheme]);

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState(newTheme);
  }, []);

  const setThemeFamily = useCallback((family: ThemeFamily) => {
    setThemeFamilyState(
      isThemeFamily(family) ? family : ("original" satisfies ThemeFamily),
    );
  }, []);

  const value = useMemo(
    () => ({
      theme,
      themeFamily,
      systemTheme,
      resolvedTheme,
      resolvedThemeFamily: `${themeFamily}-${resolvedTheme}` as const,
      toggleTheme,
      setTheme,
      setThemeFamily,
    }),
    [
      theme,
      themeFamily,
      systemTheme,
      resolvedTheme,
      toggleTheme,
      setTheme,
      setThemeFamily,
    ],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
}
