import { z } from "zod";

export const SettingsScopeSchema = z.enum([
  "USER",
  "WORKSPACE",
  "SYSTEM",
  "RUNTIME",
]);
export type SettingsScope = z.infer<typeof SettingsScopeSchema>;

export const SettingsCategoryIdSchema = z.enum([
  "overview",
  "general",
  "appearance",
  "language",
  "accessibility",
  "workspace",
  "branding",
  "modules",
  "infrastructure",
  "security",
  "audit",
  "about",
  "profile",
  "account-security",
  "users",
  "roles",
  "data-recovery",
]);
export type SettingsCategoryId = z.infer<typeof SettingsCategoryIdSchema>;

export const ThemePreferenceSchema = z.enum(["light", "dark", "system"]);
export type ThemePreference = z.infer<typeof ThemePreferenceSchema>;

export const AppearanceModeSchema = ThemePreferenceSchema;
export type AppearanceMode = ThemePreference;

export const THEME_FAMILY_VALUES = [
  "original",
  "graphite",
  "slate",
  "midnight",
  "stone",
  "studio",
] as const;
export const ThemeFamilySchema = z.enum(THEME_FAMILY_VALUES);
export type ThemeFamily = z.infer<typeof ThemeFamilySchema>;

export const SUPPORTED_LANGUAGE_VALUES = ["pt-BR", "en", "es"] as const;
export const SupportedLanguageSchema = z.enum(SUPPORTED_LANGUAGE_VALUES);
export type SupportedLanguage = z.infer<typeof SupportedLanguageSchema>;

export const DensityPreferenceSchema = z.enum([
  "compact",
  "comfortable",
  "spacious",
]);
export type DensityPreference = z.infer<typeof DensityPreferenceSchema>;
export const InterfaceDensitySchema = DensityPreferenceSchema;
export type InterfaceDensity = DensityPreference;

export const ResolvedAppearanceSchema = z.object({
  themeFamily: ThemeFamilySchema,
  appearanceMode: ThemePreferenceSchema,
  accentColor: z.enum([
    "#356c58",
    "#10b981",
    "#0d9488",
    "#0891b2",
    "#2563eb",
    "#4f46e5",
    "#7c3aed",
    "#c026d3",
    "#db2777",
    "#e11d48",
    "#dc2626",
    "#ea580c",
    "#d97706",
    "#65a30d",
    "#52525b",
  ]),
  density: DensityPreferenceSchema,
});
export type ResolvedAppearance = z.infer<typeof ResolvedAppearanceSchema>;

export const MotionPreferenceSchema = z.enum(["enabled", "reduced", "system"]);
export type MotionPreference = z.infer<typeof MotionPreferenceSchema>;

export const SidebarBehaviorSchema = z.enum([
  "expanded",
  "collapsed",
  "adaptive",
]);
export type SidebarBehavior = z.infer<typeof SidebarBehaviorSchema>;

export const DateFormatSchema = z.enum([
  "DD/MM/YYYY",
  "MM/DD/YYYY",
  "YYYY-MM-DD",
]);
export type DateFormat = z.infer<typeof DateFormatSchema>;

export const TimeFormatSchema = z.enum(["24h", "12h"]);
export type TimeFormat = z.infer<typeof TimeFormatSchema>;

export const TextScaleSchema = z.enum(["sm", "md", "lg"]);
export type TextScale = z.infer<typeof TextScaleSchema>;

export const ACCENT_COLOR_VALUES = [
  "#356c58",
  "#10b981",
  "#0d9488",
  "#0891b2",
  "#2563eb",
  "#4f46e5",
  "#7c3aed",
  "#c026d3",
  "#db2777",
  "#e11d48",
  "#dc2626",
  "#ea580c",
  "#d97706",
  "#65a30d",
  "#52525b",
] as const;
export type AccentColor = (typeof ACCENT_COLOR_VALUES)[number];

export const AccentColorIdSchema = z.enum(ACCENT_COLOR_VALUES);

export const AppearancePreferencesSchema = z.object({
  themeFamily: ThemeFamilySchema,
  appearanceMode: AppearanceModeSchema,
  accentColor: AccentColorIdSchema.nullable(),
  density: InterfaceDensitySchema,
});
export type AppearancePreferences = z.infer<typeof AppearancePreferencesSchema>;

export const AccentColorSchema = z
  .string()
  .regex(/^#[0-9a-f]{6}$/i, "Invalid accent color")
  .default("#356c58");

export const DefaultRouteSchema = z.enum([
  "catalog",
  "live-presentations",
  "live-interactions",
  "live-quiz",
  "word-cloud",
  "raffle",
  "crm",
]);
export type DefaultRoute = z.infer<typeof DefaultRouteSchema>;

export const PresentationEnabledFormatsSchema = z.object({
  pdf: z.boolean().default(true),
  pptx: z.boolean().default(true),
  markdown: z.boolean().default(true),
});
export type PresentationEnabledFormats = z.infer<
  typeof PresentationEnabledFormatsSchema
>;

export const UserPreferencesSchema = z.object({
  defaultRoute: DefaultRouteSchema.default("catalog"),
  sidebarBehavior: SidebarBehaviorSchema.default("adaptive"),
  confirmDestructiveActions: z.boolean().default(true),
  // null inherits the workspace default (then the system default).
  theme: ThemePreferenceSchema.nullable().default(null),
  themeFamily: ThemeFamilySchema.nullable().default(null),
  accentColor: z.enum(ACCENT_COLOR_VALUES).nullable().default(null),
  density: DensityPreferenceSchema.default("comfortable"),
  motion: MotionPreferenceSchema.default("system"),
  language: SupportedLanguageSchema.default("pt-BR"),
  timezone: z.string().min(1).default("America/Sao_Paulo"),
  dateFormat: DateFormatSchema.default("DD/MM/YYYY"),
  timeFormat: TimeFormatSchema.default("24h"),
  highContrast: z.boolean().default(false),
  textScale: TextScaleSchema.default("md"),
  soundEffects: z.boolean().default(true),
  presentationBetaImportModes: z.boolean().default(false),
  presentationEnabledFormats: PresentationEnabledFormatsSchema.default({
    pdf: true,
    pptx: true,
    markdown: true,
  }),
  updatedAt: z.string().default(() => new Date().toISOString()),
});
export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

// Partial updates must not inject schema defaults for omitted fields.
export const UpdateUserPreferencesInputSchema = z.object({
  defaultRoute: DefaultRouteSchema.optional(),
  sidebarBehavior: SidebarBehaviorSchema.optional(),
  confirmDestructiveActions: z.boolean().optional(),
  theme: ThemePreferenceSchema.nullable().optional(),
  themeFamily: ThemeFamilySchema.nullable().optional(),
  accentColor: z.enum(ACCENT_COLOR_VALUES).nullable().optional(),
  density: DensityPreferenceSchema.optional(),
  motion: MotionPreferenceSchema.optional(),
  language: SupportedLanguageSchema.optional(),
  timezone: z.string().min(1).optional(),
  dateFormat: DateFormatSchema.optional(),
  timeFormat: TimeFormatSchema.optional(),
  highContrast: z.boolean().optional(),
  textScale: TextScaleSchema.optional(),
  soundEffects: z.boolean().optional(),
  presentationBetaImportModes: z.boolean().optional(),
  presentationEnabledFormats: PresentationEnabledFormatsSchema.optional(),
});
export type UpdateUserPreferencesInput = z.infer<
  typeof UpdateUserPreferencesInputSchema
>;

export const WorkspaceSettingsSchema = z.object({
  workspaceId: z.string().min(1).default("default"),
  name: z.string().min(1).max(120).default("MeetStack Workspace"),
  description: z
    .string()
    .max(500)
    .default("Workspace principal para eventos e engajamento ao vivo."),
  defaultLanguage: SupportedLanguageSchema.default("pt-BR"),
  defaultTimezone: z.string().min(1).default("America/Sao_Paulo"),
  defaultThemeFamily: ThemeFamilySchema.default("original"),
  defaultAppearanceMode: ThemePreferenceSchema.default("dark"),
  accentColor: AccentColorSchema,
  updatedBy: z.string().default("system"),
  updatedAt: z.string().default(() => new Date().toISOString()),
});
export type WorkspaceSettings = z.infer<typeof WorkspaceSettingsSchema>;

export const UpdateWorkspaceSettingsInputSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(500).optional(),
  defaultLanguage: SupportedLanguageSchema.optional(),
  defaultTimezone: z.string().min(1).optional(),
  defaultThemeFamily: ThemeFamilySchema.optional(),
  defaultAppearanceMode: ThemePreferenceSchema.optional(),
  accentColor: z.enum(ACCENT_COLOR_VALUES).optional(),
});
export type UpdateWorkspaceSettingsInput = z.infer<
  typeof UpdateWorkspaceSettingsInputSchema
>;

export const SettingsRegistryItemSchema = z.object({
  key: z.string().min(1),
  category: SettingsCategoryIdSchema,
  scope: SettingsScopeSchema,
  type: z.enum(["boolean", "enum", "string", "action", "readonly"]),
  defaultValue: z.unknown(),
  requiredPermissions: z.array(z.string()).default([]),
  requiredFeature: z.string().nullable().default(null),
  persistenceStrategy: z.enum([
    "user-profile",
    "workspace-config",
    "system-config",
    "environment",
  ]),
  editable: z.boolean().default(true),
  requiresRestart: z.boolean().default(false),
  sensitive: z.boolean().default(false),
  title: z.string(),
  description: z.string(),
  searchKeywords: z.array(z.string()).default([]),
});
export type SettingsRegistryItem = z.infer<typeof SettingsRegistryItemSchema>;

export const InfrastructureServiceStateSchema = z.enum([
  "operational",
  "degraded",
  "offline",
  "maintenance",
  "unknown",
  "checking",
  "disabled",
  "not_configured",
]);
export type InfrastructureServiceState = z.infer<
  typeof InfrastructureServiceStateSchema
>;

export const InfrastructureServiceItemSchema = z.object({
  key: z.string(),
  name: z.string(),
  category: z.string(),
  status: InfrastructureServiceStateSchema,
  mode: z.string(),
  latencyMs: z.number().nullable(),
  version: z.string().nullable(),
  lastCheckedAt: z.string(),
  critical: z.boolean().default(false),
  details: z.string().optional(),
});
export type InfrastructureServiceItem = z.infer<
  typeof InfrastructureServiceItemSchema
>;

export const InfrastructureReportSchema = z.object({
  overallStatus: InfrastructureServiceStateSchema,
  mode: z.enum(["local-first", "hybrid"]),
  version: z.string(),
  environment: z.string(),
  uptime: z.number(),
  checkedAt: z.string(),
  localAutonomous: z.boolean(),
  services: z.array(InfrastructureServiceItemSchema),
});
export type InfrastructureReport = z.infer<typeof InfrastructureReportSchema>;

export const SystemAboutSchema = z.object({
  name: z.string(),
  version: z.string(),
  environment: z.string(),
  mode: z.string(),
  uptime: z.number(),
  nodeVersion: z.string(),
  architecture: z.string(),
  platform: z.string(),
  licenses: z.array(z.string()),
});
export type SystemAbout = z.infer<typeof SystemAboutSchema>;
