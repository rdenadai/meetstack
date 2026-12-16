import type {
  AccentColor,
  AppearanceMode,
  ResolvedAppearance,
  ThemeFamily,
  UserPreferences,
  WorkspaceSettings,
} from "@meetstack/contracts";
import { contrastRatio } from "./color.js";
import {
  DEFAULT_ACCENT_COLOR,
  getAccentCssVariables,
} from "./accent-tokens.js";

export type ThemeVariant = "light" | "dark";

export interface ThemeFamilyTokens {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  popover: string;
  popoverForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  border: string;
  input: string;
  sidebar: string;
  sidebarForeground: string;
  sidebarAccent: string;
  sidebarAccentForeground: string;
  sidebarBorder: string;
  destructive: string;
  destructiveForeground: string;
  success: string;
  successForeground: string;
  warning: string;
  warningForeground: string;
  info: string;
  infoForeground: string;
  sage: string;
  teal: string;
  terracotta: string;
}

export interface LocalizedText {
  "pt-BR": string;
  en: string;
}

export interface ThemeFamilyDefinition {
  id: ThemeFamily;
  name: LocalizedText;
  description: LocalizedText;
  tokens: Record<ThemeVariant, ThemeFamilyTokens>;
  preview: {
    /** Short label used as an accessibility hint for the miniature. */
    mood: LocalizedText;
  };
}

export const DEFAULT_THEME_FAMILY: ThemeFamily = "original";
export const DEFAULT_APPEARANCE_MODE: AppearanceMode = "dark";
export const DEFAULT_INTERFACE_DENSITY = "comfortable" as const;

export const THEME_REGISTRY: Record<ThemeFamily, ThemeFamilyDefinition> = {
  original: {
    id: "original",
    name: { "pt-BR": "MeetStack Original", en: "MeetStack Original" },
    description: {
      "pt-BR": "Tons naturais e sálvia, com superfícies levemente esverdeadas.",
      en: "Natural sage tones with subtly green-tinted surfaces.",
    },
    preview: {
      mood: { "pt-BR": "Acolhedor", en: "Welcoming" },
    },
    tokens: {
      light: {
        background: "80 18% 97%",
        foreground: "137 10% 14%",
        card: "0 0% 100%",
        cardForeground: "137 10% 14%",
        popover: "0 0% 100%",
        popoverForeground: "137 10% 14%",
        secondary: "100 13% 93%",
        secondaryForeground: "137 10% 14%",
        muted: "100 13% 93%",
        mutedForeground: "136 5% 39%",
        border: "105 12% 89%",
        input: "105 12% 89%",
        sidebar: "100 13% 95%",
        sidebarForeground: "137 10% 14%",
        sidebarAccent: "100 13% 91%",
        sidebarAccentForeground: "137 10% 14%",
        sidebarBorder: "105 12% 89%",
        destructive: "0 72% 45%",
        destructiveForeground: "0 0% 100%",
        success: "152 58% 31%",
        successForeground: "0 0% 100%",
        warning: "35 88% 38%",
        warningForeground: "40 100% 8%",
        info: "205 78% 38%",
        infoForeground: "0 0% 100%",
        sage: "159 34% 32%",
        teal: "164 39% 29%",
        terracotta: "18 40% 54%",
      },
      dark: {
        background: "140 11% 7%",
        foreground: "80 14% 94%",
        card: "142 11% 13%",
        cardForeground: "80 14% 94%",
        popover: "142 11% 13%",
        popoverForeground: "80 14% 94%",
        secondary: "137 7% 18%",
        secondaryForeground: "80 14% 94%",
        muted: "137 7% 18%",
        mutedForeground: "127 5% 65%",
        border: "143 11% 23%",
        input: "143 11% 23%",
        sidebar: "142 11% 9%",
        sidebarForeground: "80 14% 94%",
        sidebarAccent: "137 7% 17%",
        sidebarAccentForeground: "80 14% 94%",
        sidebarBorder: "143 11% 20%",
        destructive: "0 52% 68%",
        destructiveForeground: "140 11% 7%",
        success: "149 42% 62%",
        successForeground: "140 11% 7%",
        warning: "40 72% 62%",
        warningForeground: "40 100% 8%",
        info: "203 66% 66%",
        infoForeground: "140 11% 7%",
        sage: "132 20% 72%",
        teal: "164 26% 49%",
        terracotta: "19 47% 69%",
      },
    },
  },
  graphite: {
    id: "graphite",
    name: { "pt-BR": "Graphite", en: "Graphite" },
    description: {
      "pt-BR":
        "Monocromático empresarial em cinza carvão, com baixa saturação.",
      en: "Monochrome executive charcoal with low saturation.",
    },
    preview: {
      mood: { "pt-BR": "Empresarial", en: "Executive" },
    },
    tokens: {
      light: {
        background: "240 5% 97%",
        foreground: "240 6% 10%",
        card: "0 0% 100%",
        cardForeground: "240 6% 10%",
        popover: "0 0% 100%",
        popoverForeground: "240 6% 10%",
        secondary: "240 5% 94%",
        secondaryForeground: "240 6% 10%",
        muted: "240 5% 94%",
        mutedForeground: "240 4% 40%",
        border: "240 5% 88%",
        input: "240 5% 84%",
        sidebar: "240 5% 95%",
        sidebarForeground: "240 6% 10%",
        sidebarAccent: "240 5% 91%",
        sidebarAccentForeground: "240 6% 10%",
        sidebarBorder: "240 5% 88%",
        destructive: "0 72% 45%",
        destructiveForeground: "0 0% 100%",
        success: "152 55% 30%",
        successForeground: "0 0% 100%",
        warning: "35 88% 38%",
        warningForeground: "40 100% 8%",
        info: "210 78% 38%",
        infoForeground: "0 0% 100%",
        sage: "159 10% 34%",
        teal: "164 10% 34%",
        terracotta: "18 22% 48%",
      },
      dark: {
        background: "240 6% 7%",
        foreground: "240 5% 95%",
        card: "240 5% 11%",
        cardForeground: "240 5% 95%",
        popover: "240 5% 12%",
        popoverForeground: "240 5% 95%",
        secondary: "240 5% 16%",
        secondaryForeground: "240 5% 95%",
        muted: "240 5% 16%",
        mutedForeground: "240 4% 68%",
        border: "240 5% 22%",
        input: "240 5% 26%",
        sidebar: "240 6% 9%",
        sidebarForeground: "240 5% 92%",
        sidebarAccent: "240 5% 16%",
        sidebarAccentForeground: "240 5% 95%",
        sidebarBorder: "240 5% 19%",
        destructive: "0 62% 65%",
        destructiveForeground: "240 6% 8%",
        success: "150 44% 64%",
        successForeground: "240 6% 8%",
        warning: "40 74% 64%",
        warningForeground: "40 100% 8%",
        info: "205 68% 68%",
        infoForeground: "240 6% 8%",
        sage: "150 14% 70%",
        teal: "168 14% 62%",
        terracotta: "20 24% 68%",
      },
    },
  },
  slate: {
    id: "slate",
    name: { "pt-BR": "Slate", en: "Slate" },
    description: {
      "pt-BR":
        "Cinza-azulado corporativo, frio e técnico, com boa leitura de tabelas.",
      en: "Cool corporate blue-gray with technical clarity for tables and forms.",
    },
    preview: {
      mood: { "pt-BR": "Corporativo", en: "Corporate" },
    },
    tokens: {
      light: {
        background: "210 20% 97%",
        foreground: "215 28% 14%",
        card: "0 0% 100%",
        cardForeground: "215 28% 14%",
        popover: "0 0% 100%",
        popoverForeground: "215 28% 14%",
        secondary: "210 16% 93%",
        secondaryForeground: "215 28% 14%",
        muted: "210 16% 94%",
        mutedForeground: "215 14% 40%",
        border: "214 16% 86%",
        input: "214 16% 82%",
        sidebar: "210 18% 95%",
        sidebarForeground: "215 28% 14%",
        sidebarAccent: "212 16% 90%",
        sidebarAccentForeground: "215 28% 14%",
        sidebarBorder: "214 16% 86%",
        destructive: "0 72% 45%",
        destructiveForeground: "0 0% 100%",
        success: "152 56% 30%",
        successForeground: "0 0% 100%",
        warning: "35 88% 38%",
        warningForeground: "40 100% 8%",
        info: "210 80% 40%",
        infoForeground: "0 0% 100%",
        sage: "157 28% 32%",
        teal: "181 38% 29%",
        terracotta: "18 34% 50%",
      },
      dark: {
        background: "217 24% 8%",
        foreground: "210 20% 94%",
        card: "217 20% 12%",
        cardForeground: "210 20% 94%",
        popover: "217 20% 13%",
        popoverForeground: "210 20% 94%",
        secondary: "216 16% 17%",
        secondaryForeground: "210 20% 94%",
        muted: "216 16% 16%",
        mutedForeground: "214 12% 68%",
        border: "216 14% 23%",
        input: "216 14% 27%",
        sidebar: "217 22% 10%",
        sidebarForeground: "210 20% 92%",
        sidebarAccent: "216 16% 17%",
        sidebarAccentForeground: "210 20% 94%",
        sidebarBorder: "216 14% 20%",
        destructive: "0 62% 66%",
        destructiveForeground: "217 24% 8%",
        success: "150 42% 64%",
        successForeground: "217 24% 8%",
        warning: "40 72% 64%",
        warningForeground: "40 100% 8%",
        info: "205 70% 68%",
        infoForeground: "217 24% 8%",
        sage: "157 24% 68%",
        teal: "181 26% 62%",
        terracotta: "20 34% 68%",
      },
    },
  },
  midnight: {
    id: "midnight",
    name: { "pt-BR": "Midnight", en: "Midnight" },
    description: {
      "pt-BR": "Azul noturno profundo, discreto e técnico.",
      en: "Deep, understated, technical nocturnal navy.",
    },
    preview: {
      mood: { "pt-BR": "Técnico", en: "Technical" },
    },
    tokens: {
      light: {
        background: "214 32% 97%",
        foreground: "220 38% 13%",
        card: "0 0% 100%",
        cardForeground: "220 38% 13%",
        popover: "0 0% 100%",
        popoverForeground: "220 38% 13%",
        secondary: "218 24% 93%",
        secondaryForeground: "220 38% 13%",
        muted: "218 24% 94%",
        mutedForeground: "220 16% 40%",
        border: "216 24% 86%",
        input: "216 24% 82%",
        sidebar: "216 28% 95%",
        sidebarForeground: "220 38% 13%",
        sidebarAccent: "217 24% 90%",
        sidebarAccentForeground: "220 38% 13%",
        sidebarBorder: "216 24% 86%",
        destructive: "0 72% 45%",
        destructiveForeground: "0 0% 100%",
        success: "152 56% 30%",
        successForeground: "0 0% 100%",
        warning: "35 88% 38%",
        warningForeground: "40 100% 8%",
        info: "214 82% 42%",
        infoForeground: "0 0% 100%",
        sage: "159 30% 32%",
        teal: "184 40% 29%",
        terracotta: "18 34% 50%",
      },
      dark: {
        background: "222 40% 7%",
        foreground: "213 30% 94%",
        card: "222 34% 11%",
        cardForeground: "213 30% 94%",
        popover: "222 34% 12%",
        popoverForeground: "213 30% 94%",
        secondary: "222 28% 16%",
        secondaryForeground: "213 30% 94%",
        muted: "222 26% 15%",
        mutedForeground: "216 18% 68%",
        border: "221 24% 22%",
        input: "221 24% 27%",
        sidebar: "222 38% 9%",
        sidebarForeground: "213 30% 92%",
        sidebarAccent: "222 28% 16%",
        sidebarAccentForeground: "213 30% 94%",
        sidebarBorder: "221 24% 19%",
        destructive: "0 64% 67%",
        destructiveForeground: "222 40% 8%",
        success: "150 42% 64%",
        successForeground: "222 40% 8%",
        warning: "40 72% 64%",
        warningForeground: "40 100% 8%",
        info: "207 72% 70%",
        infoForeground: "222 40% 8%",
        sage: "155 24% 68%",
        teal: "184 28% 64%",
        terracotta: "20 34% 68%",
      },
    },
  },
  stone: {
    id: "stone",
    name: { "pt-BR": "Stone", en: "Stone" },
    description: {
      "pt-BR": "Neutro quente de tons de pedra, confortável para leitura.",
      en: "Warm neutral stone tones, comfortable for reading.",
    },
    preview: {
      mood: { "pt-BR": "Editorial", en: "Editorial" },
    },
    tokens: {
      light: {
        background: "40 22% 97%",
        foreground: "30 10% 14%",
        card: "0 0% 100%",
        cardForeground: "30 10% 14%",
        popover: "0 0% 100%",
        popoverForeground: "30 10% 14%",
        secondary: "36 16% 93%",
        secondaryForeground: "30 10% 14%",
        muted: "36 16% 94%",
        mutedForeground: "30 8% 40%",
        border: "32 14% 86%",
        input: "32 14% 82%",
        sidebar: "38 18% 95%",
        sidebarForeground: "30 10% 14%",
        sidebarAccent: "36 16% 90%",
        sidebarAccentForeground: "30 10% 14%",
        sidebarBorder: "32 14% 86%",
        destructive: "0 72% 45%",
        destructiveForeground: "0 0% 100%",
        success: "152 54% 30%",
        successForeground: "0 0% 100%",
        warning: "33 88% 38%",
        warningForeground: "40 100% 8%",
        info: "205 70% 38%",
        infoForeground: "0 0% 100%",
        sage: "155 28% 32%",
        teal: "168 32% 29%",
        terracotta: "20 42% 48%",
      },
      dark: {
        background: "30 10% 8%",
        foreground: "40 18% 94%",
        card: "30 8% 12%",
        cardForeground: "40 18% 94%",
        popover: "30 8% 13%",
        popoverForeground: "40 18% 94%",
        secondary: "30 8% 17%",
        secondaryForeground: "40 18% 94%",
        muted: "30 8% 16%",
        mutedForeground: "32 8% 68%",
        border: "30 8% 23%",
        input: "30 8% 27%",
        sidebar: "30 10% 10%",
        sidebarForeground: "40 18% 92%",
        sidebarAccent: "30 8% 17%",
        sidebarAccentForeground: "40 18% 94%",
        sidebarBorder: "30 8% 20%",
        destructive: "0 62% 66%",
        destructiveForeground: "30 10% 8%",
        success: "150 42% 64%",
        successForeground: "30 10% 8%",
        warning: "40 72% 64%",
        warningForeground: "40 100% 8%",
        info: "205 68% 68%",
        infoForeground: "30 10% 8%",
        sage: "150 22% 68%",
        teal: "170 24% 62%",
        terracotta: "22 38% 68%",
      },
    },
  },
  studio: {
    id: "studio",
    name: { "pt-BR": "Studio", en: "Studio" },
    description: {
      "pt-BR":
        "Preto e branco minimalista, com contraste pronunciado e foco nas ações.",
      en: "Minimal black and white with pronounced contrast and action-focused hierarchy.",
    },
    preview: {
      mood: { "pt-BR": "Minimalista", en: "Minimal" },
    },
    tokens: {
      light: {
        background: "0 0% 100%",
        foreground: "0 0% 4%",
        card: "0 0% 100%",
        cardForeground: "0 0% 4%",
        popover: "0 0% 100%",
        popoverForeground: "0 0% 4%",
        secondary: "0 0% 95%",
        secondaryForeground: "0 0% 4%",
        muted: "0 0% 95%",
        mutedForeground: "0 0% 36%",
        border: "0 0% 84%",
        input: "0 0% 72%",
        sidebar: "0 0% 98%",
        sidebarForeground: "0 0% 4%",
        sidebarAccent: "0 0% 92%",
        sidebarAccentForeground: "0 0% 4%",
        sidebarBorder: "0 0% 84%",
        destructive: "0 74% 42%",
        destructiveForeground: "0 0% 100%",
        success: "152 58% 28%",
        successForeground: "0 0% 100%",
        warning: "33 90% 36%",
        warningForeground: "40 100% 8%",
        info: "210 82% 38%",
        infoForeground: "0 0% 100%",
        sage: "0 0% 28%",
        teal: "0 0% 32%",
        terracotta: "0 0% 38%",
      },
      dark: {
        background: "0 0% 4%",
        foreground: "0 0% 96%",
        card: "0 0% 8%",
        cardForeground: "0 0% 96%",
        popover: "0 0% 9%",
        popoverForeground: "0 0% 96%",
        secondary: "0 0% 14%",
        secondaryForeground: "0 0% 96%",
        muted: "0 0% 13%",
        mutedForeground: "0 0% 70%",
        border: "0 0% 24%",
        input: "0 0% 32%",
        sidebar: "0 0% 6%",
        sidebarForeground: "0 0% 94%",
        sidebarAccent: "0 0% 14%",
        sidebarAccentForeground: "0 0% 96%",
        sidebarBorder: "0 0% 21%",
        destructive: "0 66% 68%",
        destructiveForeground: "0 0% 4%",
        success: "150 42% 64%",
        successForeground: "0 0% 4%",
        warning: "40 74% 64%",
        warningForeground: "40 100% 8%",
        info: "205 68% 68%",
        infoForeground: "0 0% 4%",
        sage: "0 0% 78%",
        teal: "0 0% 72%",
        terracotta: "0 0% 68%",
      },
    },
  },
};

export const THEME_FAMILIES: ThemeFamilyDefinition[] =
  Object.values(THEME_REGISTRY);

export const THEME_FAMILY_IDS = THEME_FAMILIES.map(
  (family) => family.id,
) as ThemeFamily[];

const TOKEN_CSS_NAMES: Record<keyof ThemeFamilyTokens, string> = {
  background: "--background",
  foreground: "--foreground",
  card: "--card",
  cardForeground: "--card-foreground",
  popover: "--popover",
  popoverForeground: "--popover-foreground",
  secondary: "--secondary",
  secondaryForeground: "--secondary-foreground",
  muted: "--muted",
  mutedForeground: "--muted-foreground",
  border: "--border",
  input: "--input",
  sidebar: "--sidebar",
  sidebarForeground: "--sidebar-foreground",
  sidebarAccent: "--sidebar-accent",
  sidebarAccentForeground: "--sidebar-accent-foreground",
  sidebarBorder: "--sidebar-border",
  destructive: "--destructive",
  destructiveForeground: "--destructive-foreground",
  success: "--success",
  successForeground: "--success-foreground",
  warning: "--warning",
  warningForeground: "--warning-foreground",
  info: "--info",
  infoForeground: "--info-foreground",
  sage: "--sage",
  teal: "--teal",
  terracotta: "--terracotta",
};

export function getThemeFamilyDefinition(
  family: ThemeFamily,
): ThemeFamilyDefinition {
  return THEME_REGISTRY[family] ?? THEME_REGISTRY.original;
}

export function getThemeTokens(
  family: ThemeFamily,
  variant: ThemeVariant,
): ThemeFamilyTokens {
  return getThemeFamilyDefinition(family).tokens[variant];
}

export function getThemeCssVariables(
  family: ThemeFamily,
  variant: ThemeVariant,
): Record<string, string> {
  const tokens = getThemeTokens(family, variant);
  const variables: Record<string, string> = {};
  for (const [token, value] of Object.entries(tokens) as Array<
    [keyof ThemeFamilyTokens, string]
  >) {
    variables[TOKEN_CSS_NAMES[token]] = value;
  }
  return variables;
}

export function resolveThemeVariant(
  mode: AppearanceMode,
  systemTheme: ThemeVariant,
): ThemeVariant {
  return mode === "system" ? systemTheme : mode;
}

export function getComposedThemeCssVariables(
  family: ThemeFamily,
  variant: ThemeVariant,
  accent: AccentColor,
): Record<string, string> {
  return {
    ...getThemeCssVariables(family, variant),
    ...getAccentCssVariables(accent, variant),
  };
}

export interface AppearanceResolutionInput {
  themeFamily?: ThemeFamily | null;
  theme?: AppearanceMode | null;
  accentColor?: AccentColor | null;
  density?: UserPreferences["density"];
  motion?: UserPreferences["motion"];
  highContrast?: boolean;
  textScale?: UserPreferences["textScale"];
}

export interface AppearanceWorkspaceDefaults {
  defaultThemeFamily?: ThemeFamily;
  defaultAppearanceMode?: AppearanceMode;
  accentColor?: AccentColor;
}

export interface ResolvedAppearancePreferences extends ResolvedAppearance {
  motion: UserPreferences["motion"];
  highContrast: boolean;
  textScale: UserPreferences["textScale"];
}

export function resolveAppearancePreferences(
  preferences: AppearanceResolutionInput,
  workspace?: AppearanceWorkspaceDefaults | WorkspaceSettings | null,
): ResolvedAppearancePreferences {
  const workspaceDefaults = (workspace ?? {}) as AppearanceWorkspaceDefaults;
  return {
    themeFamily:
      preferences.themeFamily ??
      workspaceDefaults.defaultThemeFamily ??
      DEFAULT_THEME_FAMILY,
    appearanceMode:
      preferences.theme ??
      workspaceDefaults.defaultAppearanceMode ??
      DEFAULT_APPEARANCE_MODE,
    accentColor:
      preferences.accentColor ??
      workspaceDefaults.accentColor ??
      DEFAULT_ACCENT_COLOR,
    density: preferences.density ?? DEFAULT_INTERFACE_DENSITY,
    motion: preferences.motion ?? "system",
    highContrast: preferences.highContrast ?? false,
    textScale: preferences.textScale ?? "md",
  };
}

/**
 * Used by token contrast tests and documentation tooling. Compares the accent
 * interactive tokens against a family variant's core surfaces.
 */
export function validateThemeContrast(
  family: ThemeFamily,
  variant: ThemeVariant,
  accentCssVariables: Record<string, string>,
): { ok: boolean; failures: string[] } {
  const tokens = getThemeTokens(family, variant);
  const failures: string[] = [];
  const check = (
    label: string,
    foreground: string,
    background: string,
    min: number,
  ) => {
    const ratio = contrastRatio(foreground, background);
    if (ratio < min) {
      failures.push(
        `${family}/${variant} ${label}: ${ratio.toFixed(2)} < ${min}`,
      );
    }
  };
  check("foreground/background", tokens.foreground, tokens.background, 4.5);
  check("card-foreground/card", tokens.cardForeground, tokens.card, 4.5);
  check("muted-foreground/muted", tokens.mutedForeground, tokens.muted, 4.5);
  check(
    "muted-foreground/background",
    tokens.mutedForeground,
    tokens.background,
    4.5,
  );
  check(
    "sidebar-foreground/sidebar",
    tokens.sidebarForeground,
    tokens.sidebar,
    4.5,
  );
  check(
    "sidebar-accent-foreground/sidebar-accent",
    tokens.sidebarAccentForeground,
    tokens.sidebarAccent,
    4.5,
  );
  check(
    "destructive/destructive-foreground",
    tokens.destructive,
    tokens.destructiveForeground,
    4.5,
  );
  const primary = accentCssVariables["--primary"];
  const primaryForeground = accentCssVariables["--primary-foreground"];
  const link = accentCssVariables["--link"];
  const ring = accentCssVariables["--ring"];
  const selected = accentCssVariables["--selected"];
  const selectedForeground = accentCssVariables["--selected-foreground"];
  if (primary && primaryForeground) {
    check("primary/primary-foreground", primary, primaryForeground, 4.5);
  }
  if (link) {
    check("link/background", link, tokens.background, 4.5);
    check("link/card", link, tokens.card, 4.5);
  }
  if (ring) {
    check("ring/background", ring, tokens.background, 3);
    check("ring/card", ring, tokens.card, 3);
  }
  if (selected && selectedForeground) {
    check("selected/selected-foreground", selected, selectedForeground, 4.5);
  }
  return { ok: failures.length === 0, failures };
}

export const APPEARANCE_TOKEN_KEYS = Object.keys(TOKEN_CSS_NAMES) as Array<
  keyof ThemeFamilyTokens
>;
