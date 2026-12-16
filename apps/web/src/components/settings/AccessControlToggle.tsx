import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Button, Switch } from "@meetstack/ui";
import type { AdminFeatureSummary } from "@meetstack/contracts";
import { TOOL_FEATURE_MAP } from "../Sidebar.js";
import {
  Presentation,
  Gift,
  Sparkles,
  Cloud,
  Trophy,
  Wrench,
} from "lucide-react";
import { useCapabilities } from "../../context/CapabilitiesContext.js";
import type { SaveStatus } from "../../context/UserPreferencesContext.js";
import { SettingsSaveIndicator } from "./SettingsPrimitives.js";

type ToolIconComponent =
  | typeof Presentation
  | typeof Gift
  | typeof Sparkles
  | typeof Cloud
  | typeof Trophy
  | typeof Wrench;

const TOOL_ICON_MAP: Record<string, ToolIconComponent> = {
  "live-presentations": Presentation,
  "live-raffle": Gift,
  "live-quiz": Sparkles,
  "word-cloud": Cloud,
  "mascot-racer": Trophy,
};

export function AccessControlRows() {
  const { t } = useTranslation(["settings", "common"]);
  const [policies, setPolicies] = useState<Record<string, boolean> | null>(
    null,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (failed) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/admin/features", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error();
        const { features }: { features: AdminFeatureSummary[] } =
          await response.json();
        const next = Object.fromEntries(
          features.map(({ definition, configuration }) => [
            definition.key,
            configuration.allowed,
          ]),
        );
        if (
          Object.values(TOOL_FEATURE_MAP).some(
            (key) => typeof next[key] !== "boolean",
          )
        )
          throw new Error();
        setPolicies(
          Object.fromEntries(
            Object.entries(next).filter(
              (entry): entry is [string, boolean] =>
                typeof entry[1] === "boolean",
            ),
          ),
        );
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [failed]);

  if (failed)
    return (
      <div className="flex items-center justify-between gap-3 p-4 text-sm">
        <span role="alert">{t("access.loadError")}</span>
        <Button variant="outline" size="sm" onClick={() => setFailed(false)}>
          {t("common:retry")}
        </Button>
      </div>
    );
  if (!policies)
    return (
      <p role="status" className="p-4 text-sm">
        {t("common:loading")}
      </p>
    );
  return Object.entries(TOOL_FEATURE_MAP).map(([toolId, featureKey]) => (
    <AccessControlToggle
      key={featureKey}
      toolId={toolId}
      featureKey={featureKey}
      initialAllowed={policies[featureKey]!}
    />
  ));
}

function AccessControlToggle({
  featureKey,
  toolId,
  initialAllowed,
}: {
  featureKey: string;
  toolId: string;
  initialAllowed: boolean;
}) {
  const { t } = useTranslation("settings");
  const { refreshCapabilities } = useCapabilities();
  const [allowed, setAllowed] = useState(initialAllowed);
  const [status, setStatus] = useState<SaveStatus>("idle");
  const label = t(`access.${featureKey}`);

  async function toggleAccess(next: boolean) {
    setStatus("saving");
    try {
      const session = await fetch("/api/auth/me", { cache: "no-store" });
      if (!session.ok) throw new Error();
      const { csrfToken } = await session.json();
      if (!csrfToken || typeof csrfToken !== "string") throw new Error();
      const response = await fetch(
        `/api/admin/features/${featureKey}/configuration`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "x-csrf-token": csrfToken,
          },
          body: JSON.stringify({
            allowed: next,
            reason: next
              ? "Public access enabled via toggle"
              : "Public access disabled via toggle",
          }),
        },
      );
      if (
        !response.ok ||
        (await response.json()).configuration.allowed !== next
      )
        throw new Error();
      setAllowed(next);
      setStatus("saved");
      await refreshCapabilities();
    } catch {
      setStatus("error");
    }
  }

  const Icon = TOOL_ICON_MAP[toolId] || Wrench;

  return (
    <div className="flex items-center gap-3 px-4 py-[var(--settings-row-py,0.875rem)]">
      <Icon
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground"
      />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-foreground">{label}</span>
          <Badge variant="outline">
            {t(allowed ? "access.public" : "access.restricted")}
          </Badge>
          <SettingsSaveIndicator status={status} />
        </div>
        <p
          id={`policy-${featureKey}`}
          className="text-xs leading-relaxed text-muted-foreground"
        >
          {t(allowed ? "access.reason.enabled" : "access.reason.disabled")}
        </p>
      </div>
      <Switch
        checked={allowed}
        disabled={status === "saving"}
        onCheckedChange={toggleAccess}
        aria-label={t("access.switch", { tool: label })}
        aria-describedby={`policy-${featureKey}`}
      />
    </div>
  );
}
