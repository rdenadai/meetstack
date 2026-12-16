import type {
  AdminFeatureSummary,
  AvailabilityMode,
  FeatureDefinition,
  FeatureKind,
  LifecycleStatus,
} from "@meetstack/contracts";

export const MODULE_TAB_IDS = [
  "overview",
  "live-engagement",
  "business",
  "platform",
  "system-core",
] as const;
export type ModuleTabId = (typeof MODULE_TAB_IDS)[number];

export const MODULE_DOMAIN_IDS = [
  "live-engagement",
  "business",
  "platform",
  "system-core",
] as const;
export type ModuleDomainId = (typeof MODULE_DOMAIN_IDS)[number];

export const AVAILABILITY_MODES: AvailabilityMode[] = [
  "ENABLED",
  "INTERNAL",
  "MAINTENANCE",
  "DISABLED",
];

export const LIFECYCLE_STATUSES: LifecycleStatus[] = [
  "PLANNED",
  "DEVELOPMENT",
  "ALPHA",
  "BETA",
  "STABLE",
  "DEPRECATED",
];

export function classifyFeatureDomain(
  definition: FeatureDefinition,
): ModuleDomainId {
  if (definition.category === "live_engagement") return "live-engagement";
  if (definition.category === "management") return "business";
  if (definition.category === "administration" || definition.isSystemCritical) {
    return "system-core";
  }
  return "platform";
}

export interface ModuleDomainSummary {
  id: ModuleDomainId;
  total: number;
  active: number;
  internal: number;
  maintenance: number;
  disabled: number;
  protectedCount: number;
  activeSessionsTotal: number;
}

export interface ModuleOperationalAlert {
  id: string;
  key: string;
  severity: "warning" | "critical";
  kind: "kill-switch" | "maintenance" | "active-sessions" | "blocked";
  title: string;
  description: string;
}

export interface ModuleOverviewMetrics {
  total: number;
  byKind: Record<FeatureKind, number>;
  byAvailability: Record<AvailabilityMode, number>;
  byLifecycle: Record<LifecycleStatus, number>;
  protectedCount: number;
  overridesCount: number;
  activeSessionsTotal: number;
  domainSummaries: Record<ModuleDomainId, ModuleDomainSummary>;
  operationalAlerts: ModuleOperationalAlert[];
}

type ModuleAlertLocale = "pt-BR" | "en";

const OPERATIONAL_ALERT_COPY: Record<
  ModuleAlertLocale,
  {
    killSwitchTitle: string;
    killSwitchDescription: string;
    maintenanceTitle: string;
    maintenanceDescription: string;
    activeSessionsTitle: string;
    activeSessionsDescription: (count: number) => string;
    blockedTitle: string;
    blockedBy: (key: string) => string;
    blockedReason: (reason: string) => string;
  }
> = {
  "pt-BR": {
    killSwitchTitle: "kill switch ativo",
    killSwitchDescription:
      "O recurso está temporariamente suspenso por um bloqueio emergencial.",
    maintenanceTitle: "em manutenção",
    maintenanceDescription: "A disponibilidade está definida como manutenção.",
    activeSessionsTitle: "sessões ativas",
    activeSessionsDescription: (count) =>
      `${count} sessão(ões) permanecem ativas enquanto o recurso não está ativo para todos.`,
    blockedTitle: "decisão efetiva bloqueada",
    blockedBy: (key) => `Bloqueado por ${key}.`,
    blockedReason: (reason) => `Motivo: ${reason}.`,
  },
  en: {
    killSwitchTitle: "kill switch active",
    killSwitchDescription:
      "The resource is temporarily suspended by an emergency block.",
    maintenanceTitle: "under maintenance",
    maintenanceDescription: "Availability is configured for maintenance.",
    activeSessionsTitle: "active sessions",
    activeSessionsDescription: (count) =>
      `${count} session(s) remain active while the resource is not active for everyone.`,
    blockedTitle: "effective decision blocked",
    blockedBy: (key) => `Blocked by ${key}.`,
    blockedReason: (reason) => `Reason: ${reason}.`,
  },
};

function emptyDomainSummary(id: ModuleDomainId): ModuleDomainSummary {
  return {
    id,
    total: 0,
    active: 0,
    internal: 0,
    maintenance: 0,
    disabled: 0,
    protectedCount: 0,
    activeSessionsTotal: 0,
  };
}

export function computeModuleOverviewMetrics(
  modules: AdminFeatureSummary[],
  locale: ModuleAlertLocale = "pt-BR",
): ModuleOverviewMetrics {
  const byKind: Record<FeatureKind, number> = {
    module: 0,
    submodule: 0,
    feature: 0,
    operation: 0,
  };
  const byAvailability: Record<AvailabilityMode, number> = {
    ENABLED: 0,
    INTERNAL: 0,
    MAINTENANCE: 0,
    DISABLED: 0,
  };
  const byLifecycle: Record<LifecycleStatus, number> = {
    PLANNED: 0,
    DEVELOPMENT: 0,
    ALPHA: 0,
    BETA: 0,
    STABLE: 0,
    DEPRECATED: 0,
  };
  const domainSummaries = Object.fromEntries(
    MODULE_DOMAIN_IDS.map((id) => [id, emptyDomainSummary(id)]),
  ) as Record<ModuleDomainId, ModuleDomainSummary>;
  const operationalAlerts: ModuleOperationalAlert[] = [];
  const alertCopy = OPERATIONAL_ALERT_COPY[locale];

  for (const summary of modules) {
    const { definition, configuration, effectiveDecision } = summary;
    const mode = configuration.availabilityMode;
    const lifecycle =
      configuration.lifecycleStatus ?? definition.lifecycleStatus;
    const domain = domainSummaries[classifyFeatureDomain(definition)];
    byKind[definition.kind] += 1;
    byAvailability[mode] += 1;
    byLifecycle[lifecycle] += 1;
    domain.total += 1;
    domain[
      mode === "ENABLED"
        ? "active"
        : (mode.toLowerCase() as "internal" | "maintenance" | "disabled")
    ] += 1;
    domain.protectedCount += definition.isSystemCritical ? 1 : 0;
    domain.activeSessionsTotal += summary.activeSessionsCount;

    if (configuration.killSwitchActive) {
      operationalAlerts.push({
        id: `${definition.key}:kill-switch`,
        key: definition.key,
        severity: "critical",
        kind: "kill-switch",
        title: `${definition.name}: ${alertCopy.killSwitchTitle}`,
        description: alertCopy.killSwitchDescription,
      });
    }
    if (mode === "MAINTENANCE") {
      operationalAlerts.push({
        id: `${definition.key}:maintenance`,
        key: definition.key,
        severity: "warning",
        kind: "maintenance",
        title: `${definition.name}: ${alertCopy.maintenanceTitle}`,
        description:
          configuration.maintenanceMessage ?? alertCopy.maintenanceDescription,
      });
    }
    if (summary.activeSessionsCount > 0 && mode !== "ENABLED") {
      operationalAlerts.push({
        id: `${definition.key}:active-sessions`,
        key: definition.key,
        severity: "warning",
        kind: "active-sessions",
        title: `${definition.name}: ${alertCopy.activeSessionsTitle}`,
        description: alertCopy.activeSessionsDescription(
          summary.activeSessionsCount,
        ),
      });
    }
    if (!effectiveDecision.allowed || effectiveDecision.blockedByKey) {
      operationalAlerts.push({
        id: `${definition.key}:blocked`,
        key: definition.key,
        severity: "critical",
        kind: "blocked",
        title: `${definition.name}: ${alertCopy.blockedTitle}`,
        description: effectiveDecision.blockedByKey
          ? alertCopy.blockedBy(effectiveDecision.blockedByKey)
          : alertCopy.blockedReason(effectiveDecision.reasonCode),
      });
    }
  }

  return {
    total: modules.length,
    byKind,
    byAvailability,
    byLifecycle,
    protectedCount: modules.filter((item) => item.definition.isSystemCritical)
      .length,
    overridesCount: modules.reduce(
      (count, item) => count + item.workspaceOverrides.length,
      0,
    ),
    activeSessionsTotal: modules.reduce(
      (count, item) => count + item.activeSessionsCount,
      0,
    ),
    domainSummaries,
    operationalAlerts,
  };
}

export interface ModuleDomainFilters {
  search?: string;
  lifecycle?: LifecycleStatus | "ALL" | "";
  availability?: AvailabilityMode | "ALL" | "";
  kind?: FeatureKind | "ALL" | "";
  effective?: "ALL" | "ENABLED" | "BLOCKED" | "DIFFERENT" | "";
}

function matchesEffective(
  summary: AdminFeatureSummary,
  value: ModuleDomainFilters["effective"],
): boolean {
  if (!value || value === "ALL") return true;
  const different =
    summary.configuration.availabilityMode !==
      summary.effectiveDecision.availabilityMode ||
    !summary.effectiveDecision.allowed;
  if (value === "DIFFERENT") return different;
  if (value === "BLOCKED")
    return (
      !summary.effectiveDecision.allowed ||
      Boolean(summary.effectiveDecision.blockedByKey)
    );
  return (
    summary.effectiveDecision.allowed &&
    summary.effectiveDecision.availabilityMode === "ENABLED"
  );
}

export function filterDomainTree(
  domainModules: AdminFeatureSummary[],
  filters: ModuleDomainFilters,
): {
  visibleModules: AdminFeatureSummary[];
  matchedKeys: string[];
  forcedExpandedKeys: string[];
} {
  const normalizedSearch = filters.search?.trim().toLowerCase() ?? "";
  const hasActiveFilter =
    normalizedSearch.length > 0 ||
    [
      filters.lifecycle,
      filters.availability,
      filters.kind,
      filters.effective,
    ].some((value) => Boolean(value && value !== "ALL"));
  const byKey = new Map(
    domainModules.map((summary) => [summary.definition.key, summary]),
  );
  const matches = domainModules.filter((summary) => {
    const { definition, configuration } = summary;
    const searchMatch =
      !normalizedSearch ||
      [definition.name, definition.key, definition.description].some((value) =>
        value.toLowerCase().includes(normalizedSearch),
      );
    const lifecycleMatch =
      !filters.lifecycle ||
      filters.lifecycle === "ALL" ||
      (configuration.lifecycleStatus ?? definition.lifecycleStatus) ===
        filters.lifecycle;
    const availabilityMatch =
      !filters.availability ||
      filters.availability === "ALL" ||
      configuration.availabilityMode === filters.availability;
    const kindMatch =
      !filters.kind ||
      filters.kind === "ALL" ||
      definition.kind === filters.kind;
    return (
      searchMatch &&
      lifecycleMatch &&
      availabilityMatch &&
      kindMatch &&
      matchesEffective(summary, filters.effective)
    );
  });
  const matchedKeys = matches.map((summary) => summary.definition.key);
  const visibleKeys = new Set(matchedKeys);
  const forcedExpandedKeys = new Set<string>();
  if (hasActiveFilter) {
    for (const summary of matches) {
      let parentKey = summary.definition.parentKey;
      while (parentKey) {
        visibleKeys.add(parentKey);
        forcedExpandedKeys.add(parentKey);
        parentKey = byKey.get(parentKey)?.definition.parentKey ?? null;
      }
    }
  }
  return {
    visibleModules: domainModules.filter((summary) =>
      visibleKeys.has(summary.definition.key),
    ),
    matchedKeys,
    forcedExpandedKeys: [...forcedExpandedKeys],
  };
}

export function readModuleTabFromUrl(url?: string): ModuleTabId {
  if (typeof window === "undefined" && !url) return "overview";
  const value = new URL(
    url ?? window.location.href,
    "http://localhost",
  ).searchParams.get("tab");
  return MODULE_TAB_IDS.includes(value as ModuleTabId)
    ? (value as ModuleTabId)
    : "overview";
}

export function writeModuleTabToUrl(tab: ModuleTabId): void {
  if (typeof window === "undefined") return;
  const url = new URL(window.location.href);
  if (url.searchParams.get("tab") === tab) return;
  url.searchParams.set("tab", tab);
  window.history.pushState(
    { ...window.history.state, moduleTab: tab },
    "",
    url,
  );
  window.dispatchEvent(new PopStateEvent("popstate"));
}

const MODULE_TAB_STORAGE_KEY = "meetstack_module_manager_tab";

export function readStoredModuleTab(): ModuleTabId {
  if (typeof window === "undefined") return "overview";
  const stored = window.localStorage.getItem(MODULE_TAB_STORAGE_KEY);
  return MODULE_TAB_IDS.includes(stored as ModuleTabId)
    ? (stored as ModuleTabId)
    : "overview";
}

export function storeModuleTab(tab: ModuleTabId): void {
  if (typeof window !== "undefined")
    window.localStorage.setItem(MODULE_TAB_STORAGE_KEY, tab);
}
