import type { CSSProperties } from "react";
import { ACCENT_COLOR_VALUES, type AccentColor } from "@meetstack/contracts";

import { ensureContrast, formatHsl, parseHsl } from "./color.js";

export interface AccentTokens {
  light: string;
  dark: string;
  lightForeground: string;
  darkForeground: string;
  hex: string;
}

export interface ResolvedAccentCssVariables {
  primary: string;
  primaryForeground: string;
  accent: string;
  accentForeground: string;
  selected: string;
  selectedForeground: string;
  ring: string;
  link: string;
  interactiveHover: string;
  interactiveActive: string;
}

// Conservative surface samples per mode so links and focus rings remain
// readable on backgrounds, cards, popovers and sidebar surfaces of every family.
const LIGHT_CONTRAST_SURFACES = ["0 0% 100%", "80 18% 97%", "40 22% 97%"];
const DARK_CONTRAST_SURFACES = ["0 0% 18%", "220 30% 13%", "30 10% 12%"];

export function getResolvedAccentTokens(
  accent: AccentColor,
  theme: "light" | "dark",
): ResolvedAccentCssVariables {
  const tokens = ACCENT_TOKENS[accent];
  const primary = theme === "dark" ? tokens.dark : tokens.light;
  const primaryForeground =
    theme === "dark" ? tokens.darkForeground : tokens.lightForeground;
  const primaryHsl = parseHsl(primary);
  const hue = primaryHsl.h;
  const surfaces =
    theme === "dark" ? DARK_CONTRAST_SURFACES : LIGHT_CONTRAST_SURFACES;
  const link = formatHsl(
    ensureContrast(
      primaryHsl,
      surfaces,
      4.6,
      theme === "dark" ? "lighter" : "darker",
    ),
  );
  const ring = formatHsl(
    ensureContrast(
      primaryHsl,
      surfaces,
      3.2,
      theme === "dark" ? "lighter" : "darker",
    ),
  );
  const accentBackground =
    theme === "dark" ? `${hue} 22% 18%` : `${hue} 28% 93%`;
  const selectedBackground =
    theme === "dark" ? `${hue} 28% 21%` : `${hue} 32% 89%`;
  const interactiveHover =
    theme === "dark" ? `${hue} 25% 20%` : `${hue} 30% 92%`;
  const interactiveActive =
    theme === "dark" ? `${hue} 30% 26%` : `${hue} 34% 86%`;
  const accentForeground = theme === "dark" ? "80 14% 94%" : "137 10% 14%";

  return {
    primary,
    primaryForeground,
    accent: accentBackground,
    accentForeground,
    selected: selectedBackground,
    selectedForeground: accentForeground,
    ring,
    link,
    interactiveHover,
    interactiveActive,
  };
}

export const DEFAULT_ACCENT_COLOR: AccentColor = "#356c58";

function hexToRgb(hex: string): [number, number, number] | null {
  const match = hex.trim().match(/^#([0-9a-f]{6})$/i);
  if (!match?.[1]) return null;
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function resolveAccentColorId(
  value: string | null | undefined,
): AccentColor | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase();
  if ((ACCENT_COLOR_VALUES as readonly string[]).includes(normalized)) {
    return normalized as AccentColor;
  }
  const rgb = hexToRgb(normalized);
  if (!rgb) return null;
  let closest: AccentColor = DEFAULT_ACCENT_COLOR;
  let closestDistance = Number.POSITIVE_INFINITY;
  for (const color of ACCENT_COLOR_VALUES) {
    const candidate = hexToRgb(color);
    if (!candidate) continue;
    const distance =
      (candidate[0] - rgb[0]) ** 2 +
      (candidate[1] - rgb[1]) ** 2 +
      (candidate[2] - rgb[2]) ** 2;
    if (distance < closestDistance) {
      closestDistance = distance;
      closest = color;
    }
  }
  return closest;
}

export const ACCENT_TOKENS: Record<AccentColor, AccentTokens> = {
  "#356c58": {
    light: "159 34% 32%",
    dark: "132 20% 72%",
    lightForeground: "80 18% 97%",
    darkForeground: "140 11% 7%",
    hex: "#356c58",
  },
  "#10b981": {
    light: "160 84% 26%",
    dark: "158 64% 52%",
    lightForeground: "0 0% 100%",
    darkForeground: "145 80% 8%",
    hex: "#10b981",
  },
  "#0d9488": {
    light: "175 84% 26%",
    dark: "172 66% 50%",
    lightForeground: "0 0% 100%",
    darkForeground: "175 80% 8%",
    hex: "#0d9488",
  },
  "#2563eb": {
    light: "221 83% 53%",
    dark: "217 91% 65%",
    lightForeground: "0 0% 100%",
    darkForeground: "222 47% 11%",
    hex: "#2563eb",
  },
  "#0891b2": {
    light: "188 91% 30%",
    dark: "188 86% 53%",
    lightForeground: "0 0% 100%",
    darkForeground: "192 80% 8%",
    hex: "#0891b2",
  },
  "#4f46e5": {
    light: "239 84% 60%",
    dark: "234 89% 74%",
    lightForeground: "0 0% 100%",
    darkForeground: "244 47% 12%",
    hex: "#4f46e5",
  },
  "#7c3aed": {
    light: "263 70% 50%",
    dark: "258 90% 76%",
    lightForeground: "0 0% 100%",
    darkForeground: "270 50% 10%",
    hex: "#7c3aed",
  },
  "#c026d3": {
    light: "292 76% 44%",
    dark: "292 84% 66%",
    lightForeground: "0 0% 100%",
    darkForeground: "292 60% 10%",
    hex: "#c026d3",
  },
  "#d97706": {
    light: "38 92% 46%",
    dark: "43 96% 54%",
    lightForeground: "40 100% 8%",
    darkForeground: "40 100% 8%",
    hex: "#d97706",
  },
  "#db2777": {
    light: "330 81% 47%",
    dark: "330 81% 67%",
    lightForeground: "0 0% 100%",
    darkForeground: "333 60% 10%",
    hex: "#db2777",
  },
  "#e11d48": {
    light: "347 77% 46%",
    dark: "347 82% 62%",
    lightForeground: "0 0% 100%",
    darkForeground: "347 60% 10%",
    hex: "#e11d48",
  },
  "#dc2626": {
    light: "0 76% 45%",
    dark: "356 76% 52%",
    lightForeground: "0 0% 100%",
    darkForeground: "0 0% 100%",
    hex: "#dc2626",
  },
  "#ea580c": {
    light: "20 92% 48%",
    dark: "22 95% 54%",
    lightForeground: "20 100% 8%",
    darkForeground: "22 100% 8%",
    hex: "#ea580c",
  },
  "#65a30d": {
    light: "84 85% 44%",
    dark: "83 78% 55%",
    lightForeground: "84 100% 8%",
    darkForeground: "84 100% 8%",
    hex: "#65a30d",
  },
  "#52525b": {
    light: "240 4% 34%",
    dark: "240 5% 72%",
    lightForeground: "0 0% 100%",
    darkForeground: "240 6% 10%",
    hex: "#52525b",
  },
};

export const ACCENT_COLOR_LABELS: Record<
  AccentColor,
  { key: string; pt: string; en: string }
> = {
  "#356c58": { key: "sage", pt: "Sálvia", en: "Sage" },
  "#10b981": { key: "emerald", pt: "Verde", en: "Green" },
  "#0d9488": { key: "teal", pt: "Turquesa", en: "Teal" },
  "#2563eb": { key: "blue", pt: "Azul", en: "Blue" },
  "#0891b2": { key: "cyan", pt: "Ciano", en: "Cyan" },
  "#4f46e5": { key: "indigo", pt: "Índigo", en: "Indigo" },
  "#7c3aed": { key: "violet", pt: "Violeta", en: "Violet" },
  "#c026d3": { key: "fuchsia", pt: "Fúcsia", en: "Fuchsia" },
  "#d97706": { key: "amber", pt: "Âmbar", en: "Amber" },
  "#db2777": { key: "pink", pt: "Rosa", en: "Pink" },
  "#e11d48": { key: "rose", pt: "Carmim", en: "Rose" },
  "#dc2626": { key: "red", pt: "Vermelho", en: "Red" },
  "#ea580c": { key: "orange", pt: "Laranja", en: "Orange" },
  "#65a30d": { key: "lime", pt: "Lima", en: "Lime" },
  "#52525b": { key: "neutral", pt: "Neutro", en: "Neutral" },
};

export const THEME_SURFACE_TOKENS: Record<
  "light" | "dark",
  Record<string, string>
> = {
  light: {
    "--background": "80 18% 97%",
    "--foreground": "137 10% 14%",
    "--card": "0 0% 100%",
    "--card-foreground": "137 10% 14%",
    "--secondary": "100 13% 93%",
    "--secondary-foreground": "137 10% 14%",
    "--muted": "100 13% 93%",
    "--muted-foreground": "136 5% 43%",
    "--border": "105 12% 89%",
    "--input": "105 12% 89%",
  },
  dark: {
    "--background": "140 11% 7%",
    "--foreground": "80 14% 94%",
    "--card": "142 11% 13%",
    "--card-foreground": "80 14% 94%",
    "--secondary": "137 7% 18%",
    "--secondary-foreground": "80 14% 94%",
    "--muted": "137 7% 18%",
    "--muted-foreground": "127 5% 65%",
    "--border": "143 11% 23%",
    "--input": "143 11% 23%",
  },
};

export function getAccentCssVariables(
  accent: AccentColor,
  theme: "light" | "dark",
): Record<string, string> {
  const tokens = ACCENT_TOKENS[accent];
  const resolved = getResolvedAccentTokens(accent, theme);

  return {
    "--primary": resolved.primary,
    "--primary-foreground": resolved.primaryForeground,
    "--ring": resolved.ring,
    "--accent": resolved.accent,
    "--accent-foreground": resolved.accentForeground,
    "--selected": resolved.selected,
    "--selected-foreground": resolved.selectedForeground,
    "--link": resolved.link,
    "--interactive-hover": resolved.interactiveHover,
    "--interactive-active": resolved.interactiveActive,
    "--sidebar-primary": resolved.primary,
    "--sidebar-primary-foreground": resolved.primaryForeground,
    "--sidebar-ring": resolved.ring,
    "--color-primary": tokens.hex,
    "--color-accent": tokens.hex,
  };
}

export function getPreviewThemeCssVariables(
  accent: AccentColor,
  theme: "light" | "dark",
): CSSProperties {
  return {
    ...THEME_SURFACE_TOKENS[theme],
    ...getAccentCssVariables(accent, theme),
  } as CSSProperties;
}

export function getSwatchPresentation(
  accent: AccentColor,
  theme: "light" | "dark",
): { fill: string; foreground: string; ring: string } {
  const tokens = ACCENT_TOKENS[accent];
  const fill = theme === "dark" ? tokens.dark : tokens.light;
  const foreground =
    theme === "dark" ? tokens.darkForeground : tokens.lightForeground;
  return {
    fill: `hsl(${fill})`,
    foreground: `hsl(${foreground})`,
    ring: `hsl(${fill})`,
  };
}

// Keep this assertion close to the canonical list so a new contract value cannot
// silently miss a label or token entry.
const _allAccentColorsHaveTokens: Record<AccentColor, AccentTokens> =
  ACCENT_TOKENS;
void _allAccentColorsHaveTokens;

const PUBLIC_OR_STAGE_PREFIXES = [
  "/stage/",
  "/session/",
  "/remote/",
  "/raffle/",
  "/sorteio/",
  "/racer/",
  "/interactions/",
  "/quiz/",
  "/join/",
];

export function isPublicOrStageRoute(pathname: string): boolean {
  const lower = pathname.toLowerCase();
  return PUBLIC_OR_STAGE_PREFIXES.some((prefix) => lower.startsWith(prefix));
}
