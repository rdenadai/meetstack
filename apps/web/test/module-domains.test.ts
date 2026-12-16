import { describe, expect, it } from "vitest";
import { DEFAULT_MEETSTACK_FEATURES } from "@meetstack/core";
import type {
  AdminFeatureSummary,
  FeatureDefinition,
} from "@meetstack/contracts";
import {
  classifyFeatureDomain,
  computeModuleOverviewMetrics,
  filterDomainTree,
} from "../src/lib/module-domains.js";

function summary(
  definition: FeatureDefinition,
  overrides: Partial<AdminFeatureSummary> = {},
): AdminFeatureSummary {
  return {
    definition,
    configuration: {
      featureKey: definition.key,
      scopeType: "GLOBAL",
      scopeId: "global",
      availabilityMode: definition.defaultAvailability,
      lifecycleStatus: definition.lifecycleStatus,
      maintenanceMessage: null,
      killSwitchActive: false,
      disablePolicy: "graceful",
      allowedRoles: [],
      allowedUserIds: [],
      internalTesters: [],
      blockedOperations: [],
      rolloutPercentage: 100,
      updatedBy: "test",
      updatedAt: new Date(0).toISOString(),
      version: 1,
      reason: null,
    },
    effectiveDecision: {
      featureKey: definition.key,
      allowed: definition.defaultAvailability === "ENABLED",
      visibleInNavigation: true,
      reasonCode:
        definition.defaultAvailability === "ENABLED"
          ? "FEATURE_ENABLED"
          : "FEATURE_DISABLED",
      availabilityMode: definition.defaultAvailability,
      lifecycleStatus: definition.lifecycleStatus,
      effectiveScope: "GLOBAL",
      maintenanceMessage: null,
      blockedByKey: null,
      killSwitchActive: false,
      isSystemCritical: definition.isSystemCritical,
      disablePolicy: "graceful",
      gracefulActiveSessions: false,
    },
    workspaceOverrides: [],
    activeSessionsCount: 0,
    ...overrides,
  };
}

describe("module domain helpers", () => {
  it("classifies all 17 registered features into the five-tab model", () => {
    expect(DEFAULT_MEETSTACK_FEATURES).toHaveLength(17);
    const domains = DEFAULT_MEETSTACK_FEATURES.map(classifyFeatureDomain);
    expect(domains).toContain("live-engagement");
    expect(domains).toContain("business");
    expect(domains).toContain("platform");
    expect(domains).toContain("system-core");
    const settings = DEFAULT_MEETSTACK_FEATURES.find(
      (feature) => feature.key === "settings",
    );
    expect(settings).toBeDefined();
    expect(classifyFeatureDomain(settings!)).toBe("system-core");
  });

  it("computes real overview metrics and operational alerts", () => {
    const modules = DEFAULT_MEETSTACK_FEATURES.map((feature) =>
      summary(feature),
    );
    const metrics = computeModuleOverviewMetrics(modules);
    expect(metrics.total).toBe(17);
    expect(metrics.byKind.module).toBeGreaterThan(0);
    expect(metrics.byAvailability.ENABLED).toBeGreaterThan(0);
    expect(metrics.protectedCount).toBeGreaterThan(0);
    expect(
      metrics.domainSummaries["system-core"].protectedCount,
    ).toBeGreaterThan(0);

    const maintenance = summary(
      DEFAULT_MEETSTACK_FEATURES.find((feature) => feature.key === "crm")!,
      {
        configuration: {
          ...summary(
            DEFAULT_MEETSTACK_FEATURES.find(
              (feature) => feature.key === "crm",
            )!,
          ).configuration,
          availabilityMode: "MAINTENANCE",
          maintenanceMessage: "Deploy",
          killSwitchActive: true,
        },
        activeSessionsCount: 2,
      },
    );
    const alerted = computeModuleOverviewMetrics([maintenance]);
    expect(alerted.operationalAlerts.map((alert) => alert.kind)).toEqual(
      expect.arrayContaining(["kill-switch", "maintenance", "active-sessions"]),
    );
  });

  it("includes and expands ancestors for hierarchical matches", () => {
    const modules = DEFAULT_MEETSTACK_FEATURES.map((feature) =>
      summary(feature),
    );
    const result = filterDomainTree(
      modules.filter((item) => item.definition.category === "live_engagement"),
      { search: "analytics" },
    );
    expect(result.matchedKeys).toEqual(["quiz.analytics"]);
    expect(result.visibleModules.map((item) => item.definition.key)).toEqual([
      "live_engagement",
      "interactions",
      "quiz",
      "quiz.analytics",
    ]);
    expect(result.forcedExpandedKeys).toEqual(
      expect.arrayContaining(["live_engagement", "interactions", "quiz"]),
    );
  });

  it("does not force expansion without an active filter", () => {
    const modules = DEFAULT_MEETSTACK_FEATURES.map((feature) =>
      summary(feature),
    );
    expect(filterDomainTree(modules, {}).forcedExpandedKeys).toEqual([]);
    expect(
      filterDomainTree(modules, { search: "analytics" }).forcedExpandedKeys,
    ).not.toEqual([]);
  });

  it("combines lifecycle, availability, kind, and effective filters", () => {
    const modules = DEFAULT_MEETSTACK_FEATURES.map((feature) =>
      summary(feature),
    );
    const quiz = modules.find((item) => item.definition.key === "quiz")!;
    quiz.effectiveDecision.allowed = false;
    quiz.effectiveDecision.blockedByKey = "interactions";
    const result = filterDomainTree(modules, {
      search: "quiz",
      lifecycle: "STABLE",
      availability: "ENABLED",
      kind: "feature",
      effective: "BLOCKED",
    });
    expect(result.matchedKeys).toEqual(["quiz"]);
  });
});
