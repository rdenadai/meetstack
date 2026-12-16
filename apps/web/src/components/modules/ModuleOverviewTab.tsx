import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Layers3,
  Lock,
  ShieldAlert,
} from "lucide-react";
import { Badge, Card, cn, studioFetch } from "@meetstack/ui";
import type { AdminFeatureSummary } from "@meetstack/contracts";
import {
  MODULE_DOMAIN_IDS,
  computeModuleOverviewMetrics,
  type ModuleDomainId,
} from "../../lib/module-domains.js";

const DOMAIN_LABELS: Record<ModuleDomainId, { pt: string; en: string }> = {
  "live-engagement": { pt: "Engajamento ao vivo", en: "Live engagement" },
  business: { pt: "Negócios", en: "Business" },
  platform: { pt: "Plataforma", en: "Platform" },
  "system-core": { pt: "Núcleo do sistema", en: "System core" },
};

const AVAILABILITY_ORDER = [
  "ENABLED",
  "INTERNAL",
  "MAINTENANCE",
  "DISABLED",
] as const;

export function ModuleOverviewTab({
  modules,
  loading,
  onSelectDomain,
}: {
  modules: AdminFeatureSummary[];
  loading?: boolean;
  onSelectDomain: (domain: ModuleDomainId) => void;
}) {
  const { t, i18n } = useTranslation(["settings", "common"]);
  const [auditEvents, setAuditEvents] = useState<
    Array<{
      id: string;
      action: string;
      target?: string;
      actorName?: string;
      timestamp: string;
      category?: string;
    }>
  >([]);
  const [auditState, setAuditState] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const isPortuguese = i18n.resolvedLanguage?.startsWith("pt") ?? true;
  const metrics = useMemo(
    () => computeModuleOverviewMetrics(modules, isPortuguese ? "pt-BR" : "en"),
    [isPortuguese, modules],
  );

  useEffect(() => {
    let active = true;
    setAuditState("loading");
    void studioFetch("/api/settings/audit?limit=15", { credentials: "include" })
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = (await response.json()) as { events?: typeof auditEvents };
        if (!active) return;
        setAuditEvents(
          (data.events ?? []).filter((event) => event.category === "modules"),
        );
        setAuditState("ready");
      })
      .catch(() => {
        if (active) setAuditState("error");
      });
    return () => {
      active = false;
    };
  }, []);

  const total = Math.max(1, metrics.total);
  const domainLabel = (domain: ModuleDomainId) =>
    t(
      `settings:modules.domains.${domain}.title`,
      isPortuguese ? DOMAIN_LABELS[domain].pt : DOMAIN_LABELS[domain].en,
    );
  const availabilityLabel = (mode: string) =>
    t(`settings:modules.modes.${mode}`, mode);

  return (
    <div className="space-y-3" data-testid="module-overview-tab">
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <MetricCard
          label={t("settings:modules.overview.total", "Registros gerenciáveis")}
          value={metrics.total}
          detail={`${metrics.byKind.module} ${t("settings:modules.overview.modules", "módulos")} · ${metrics.byKind.feature} ${t("settings:modules.overview.features", "features")}`}
          icon={Layers3}
          loading={loading}
        />
        <MetricCard
          label={availabilityLabel("ENABLED")}
          value={metrics.byAvailability.ENABLED}
          detail={`${metrics.activeSessionsTotal} ${t("settings:modules.overview.sessions", "sessões ativas")}`}
          icon={CheckCircle2}
          tone="success"
          loading={loading}
        />
        <MetricCard
          label={t(
            "settings:modules.overview.protected",
            "Componentes protegidos",
          )}
          value={metrics.protectedCount}
          detail={`${metrics.overridesCount} ${t("settings:modules.overview.overrides", "overrides")}`}
          icon={Lock}
          loading={loading}
        />
        <MetricCard
          label={t("settings:modules.overview.alerts", "Alertas operacionais")}
          value={metrics.operationalAlerts.length}
          detail={
            metrics.operationalAlerts.length === 0
              ? t("settings:modules.overview.healthy", "Nenhum risco detectado")
              : t(
                  "settings:modules.overview.review",
                  "Revisar antes de alterar",
                )
          }
          icon={metrics.operationalAlerts.length ? ShieldAlert : CheckCircle2}
          tone={metrics.operationalAlerts.length ? "warning" : "success"}
          loading={loading}
        />
      </div>

      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
        <Card className="space-y-3 border-border bg-card p-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {t(
                "settings:modules.overview.availability",
                "Distribuição por disponibilidade",
              )}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {t(
                "settings:modules.overview.availabilityDesc",
                "Estado configurado dos registros gerenciáveis.",
              )}
            </p>
          </div>
          <div
            className="flex h-3 overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={t(
              "settings:modules.overview.availability",
              "Distribuição por disponibilidade",
            )}
          >
            {AVAILABILITY_ORDER.map((mode) => (
              <div
                key={mode}
                className={cn(
                  mode === "ENABLED" && "bg-emerald-500",
                  mode === "INTERNAL" && "bg-primary",
                  mode === "MAINTENANCE" && "bg-amber-500",
                  mode === "DISABLED" && "bg-muted-foreground/40",
                )}
                style={{
                  width: `${(metrics.byAvailability[mode] / total) * 100}%`,
                }}
                title={`${availabilityLabel(mode)}: ${metrics.byAvailability[mode]}`}
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            {AVAILABILITY_ORDER.map((mode) => (
              <div
                key={mode}
                className="flex items-center justify-between gap-2 text-muted-foreground"
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  <span
                    className={cn(
                      "h-2 w-2 shrink-0 rounded-full",
                      mode === "ENABLED"
                        ? "bg-emerald-500"
                        : mode === "INTERNAL"
                          ? "bg-primary"
                          : mode === "MAINTENANCE"
                            ? "bg-amber-500"
                            : "bg-muted-foreground/40",
                    )}
                  />
                  <span className="truncate">{availabilityLabel(mode)}</span>
                </span>
                <span className="tabular-nums font-medium text-foreground">
                  {metrics.byAvailability[mode]}
                </span>
              </div>
            ))}
          </div>
        </Card>

        <Card className="space-y-3 border-border bg-card p-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {t("settings:modules.overview.maturity", "Maturidade")}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {t(
                "settings:modules.overview.maturityDesc",
                "Distribuição por estágio de evolução.",
              )}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-x-3 gap-y-1 text-xs">
            {Object.entries(metrics.byLifecycle).map(([lifecycle, count]) => (
              <div
                key={lifecycle}
                className="flex items-center justify-between gap-2 border-b border-border/60 pb-1"
              >
                <span className="truncate text-muted-foreground">
                  {t(
                    `settings:modules.lifecycleStatuses.${lifecycle}`,
                    lifecycle,
                  )}
                </span>
                <span className="tabular-nums font-medium text-foreground">
                  {count}
                </span>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <section className="space-y-2">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {t("settings:modules.overview.domains", "Domínios")}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {t(
                "settings:modules.overview.domainsDesc",
                "Acesse rapidamente um recorte do catálogo.",
              )}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {MODULE_DOMAIN_IDS.map((domain) => {
            const summary = metrics.domainSummaries[domain];
            return (
              <button
                key={domain}
                type="button"
                data-testid={`module-domain-card-${domain}`}
                onClick={() => onSelectDomain(domain)}
                className="rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-primary/50 hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h4 className="truncate text-sm font-semibold text-foreground">
                      {domainLabel(domain)}
                    </h4>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {summary.total}{" "}
                      {t("settings:modules.overview.records", "registros")}
                    </p>
                  </div>
                  <span className="rounded-full bg-muted px-2 py-1 text-xs font-semibold tabular-nums text-foreground">
                    {summary.active}
                  </span>
                </div>
                <div className="mt-2 flex flex-nowrap gap-1 overflow-hidden">
                  <Badge
                    variant="outline"
                    className="whitespace-nowrap px-1.5 text-[10px]"
                  >
                    {summary.internal} {availabilityLabel("INTERNAL")}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="whitespace-nowrap px-1.5 text-[10px]"
                  >
                    {summary.maintenance} {availabilityLabel("MAINTENANCE")}
                  </Badge>
                  <Badge
                    variant="outline"
                    className="whitespace-nowrap px-1.5 text-[10px]"
                  >
                    {summary.disabled} {availabilityLabel("DISABLED")}
                  </Badge>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
        <Card className="space-y-2.5 border-border bg-card p-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-foreground">
              {t(
                "settings:modules.overview.operationalAlerts",
                "Alertas operacionais",
              )}
            </h3>
            {metrics.operationalAlerts.length > 0 && (
              <Badge
                variant="outline"
                className="border-amber-500/30 text-amber-600"
              >
                {metrics.operationalAlerts.length}
              </Badge>
            )}
          </div>
          {metrics.operationalAlerts.length === 0 ? (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {t(
                "settings:modules.overview.noAlerts",
                "Tudo saudável: não há alertas operacionais ativos.",
              )}
            </div>
          ) : (
            <div className="max-h-[156px] space-y-1.5 overflow-y-auto pr-1">
              {metrics.operationalAlerts.slice(0, 6).map((alert) => (
                <div
                  key={alert.id}
                  className="flex gap-2 rounded-lg border border-border/70 px-2.5 py-1.5 text-xs"
                >
                  <AlertTriangle
                    className={cn(
                      "mt-0.5 h-4 w-4 shrink-0",
                      alert.severity === "critical"
                        ? "text-rose-500"
                        : "text-amber-500",
                    )}
                  />
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{alert.title}</p>
                    <p className="mt-0.5 text-muted-foreground">
                      {alert.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-2.5 border-border bg-card p-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-foreground">
              {t(
                "settings:modules.overview.recentChanges",
                "Mudanças administrativas recentes",
              )}
            </h3>
            <Clock3 className="h-4 w-4 text-muted-foreground" />
          </div>
          {auditState === "loading" ? (
            <p className="text-xs text-muted-foreground">
              {t(
                "settings:modules.overview.auditLoading",
                "Carregando histórico...",
              )}
            </p>
          ) : auditState === "error" ? (
            <p className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              {t(
                "settings:modules.overview.auditUnavailable",
                "Histórico indisponível para esta sessão.",
              )}
            </p>
          ) : auditEvents.length === 0 ? (
            <p className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              {t(
                "settings:modules.overview.auditEmpty",
                "Nenhuma mudança de módulo recente.",
              )}
            </p>
          ) : (
            <div className="max-h-[156px] space-y-1.5 overflow-y-auto pr-1">
              {auditEvents.slice(0, 5).map((event) => (
                <div
                  key={event.id}
                  className="flex items-start justify-between gap-3 border-b border-border/60 px-2.5 py-1.5 text-xs last:border-0"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-foreground">
                      {event.action} · {event.target ?? "—"}
                    </p>
                    <p className="mt-0.5 truncate text-muted-foreground">
                      {event.actorName ??
                        t("settings:modules.systemActor", "Sistema")}
                    </p>
                  </div>
                  <time className="shrink-0 text-[10px] text-muted-foreground">
                    {new Date(event.timestamp).toLocaleDateString(
                      isPortuguese ? "pt-BR" : "en-US",
                    )}
                  </time>
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>
    </div>
  );
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone = "default",
  loading,
}: {
  label: string;
  value: number;
  detail: string;
  icon: typeof Layers3;
  tone?: "default" | "success" | "warning";
  loading?: boolean;
}) {
  return (
    <Card className="border-border bg-card px-3.5 py-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs text-muted-foreground">{label}</p>
          <p className="mt-0.5 text-xl font-semibold tabular-nums text-foreground">
            {loading ? "—" : value}
          </p>
          <p className="mt-1 truncate text-[11px] text-muted-foreground">
            {detail}
          </p>
        </div>
        <Icon
          className={cn(
            "h-4 w-4 shrink-0",
            tone === "success"
              ? "text-emerald-500"
              : tone === "warning"
                ? "text-amber-500"
                : "text-primary",
          )}
        />
      </div>
    </Card>
  );
}
