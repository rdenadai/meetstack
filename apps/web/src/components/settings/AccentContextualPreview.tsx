import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AccentColor } from "@meetstack/contracts";
import { cn } from "@meetstack/ui";
import { getPreviewThemeCssVariables } from "../../lib/accent-tokens.js";

export function AccentContextualPreview({
  accentColor,
  initialTheme,
  userFirstName,
}: {
  accentColor: AccentColor;
  initialTheme: "light" | "dark";
  userFirstName?: string;
}) {
  const { t } = useTranslation("settings");
  const [previewTheme, setPreviewTheme] = useState<"light" | "dark">(
    initialTheme,
  );

  useEffect(() => {
    setPreviewTheme(initialTheme);
  }, [initialTheme]);

  const greeting = userFirstName
    ? t("settings:accent.previewMain.greetingNamed", {
        name: userFirstName,
        defaultValue: `Olá, ${userFirstName}`,
      })
    : t("settings:accent.previewMain.greeting", "Olá");

  return (
    <section
      className="space-y-2.5"
      aria-label={t("settings:accent.previewAriaLabel", "Preview")}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-foreground">
          {t("settings:accent.previewTitle", "Pré-visualização")}
        </p>
        <div
          className="inline-flex items-center rounded-md border border-border bg-muted/60 p-0.5 text-[11px]"
          data-testid="accent-preview-theme-toggle"
          role="group"
          aria-label={t("settings:accent.previewAriaLabel", "Preview")}
        >
          <button
            type="button"
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded px-2 transition-colors",
              previewTheme === "light"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
            data-testid="accent-preview-theme-light"
            aria-pressed={previewTheme === "light"}
            onClick={() => setPreviewTheme("light")}
          >
            <Sun className="h-3.5 w-3.5" aria-hidden="true" />
            {t("settings:accent.previewLight", "Claro")}
          </button>
          <button
            type="button"
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded px-2 transition-colors",
              previewTheme === "dark"
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
            data-testid="accent-preview-theme-dark"
            aria-pressed={previewTheme === "dark"}
            onClick={() => setPreviewTheme("dark")}
          >
            <Moon className="h-3.5 w-3.5" aria-hidden="true" />
            {t("settings:accent.previewDark", "Escuro")}
          </button>
        </div>
      </div>

      <div
        className="grid min-h-[220px] grid-cols-[112px_1fr] overflow-hidden rounded-lg border border-border bg-background text-foreground transition-colors duration-200"
        data-testid="accent-contextual-preview"
        data-preview-theme={previewTheme}
        style={getPreviewThemeCssVariables(accentColor, previewTheme)}
      >
        <aside className="border-r border-border bg-card p-2.5">
          <div className="mb-4 flex items-center gap-1.5 px-1 text-[10px] font-bold tracking-tight">
            <span className="h-4 w-4 rounded bg-primary" />
            MeetStack
          </div>
          <nav
            aria-label={t("settings:accent.previewNav.ariaLabel", "Navegação")}
            className="space-y-1 text-[10px]"
          >
            {[
              t("settings:accent.previewNav.overview", "Visão geral"),
              t("settings:accent.previewNav.live", "Apresentações ao vivo"),
              t("settings:accent.previewNav.raffles", "Sorteios"),
              t("settings:accent.previewNav.settings", "Configurações"),
            ].map((item, index) => (
              <div
                key={item}
                className={cn(
                  "relative rounded px-2 py-1.5 text-muted-foreground",
                  index === 0 &&
                    "bg-accent font-semibold text-accent-foreground",
                )}
              >
                {index === 0 && (
                  <span className="absolute inset-y-1 left-0.5 w-0.5 rounded-full bg-primary" />
                )}
                {item}
              </div>
            ))}
          </nav>
        </aside>

        <main className="space-y-3 bg-background p-3.5">
          <div>
            <p className="text-[9px] font-medium text-muted-foreground">
              {t("settings:accent.previewMain.workspaceLabel", "Workspace")}
            </p>
            <h3 className="text-sm font-semibold tracking-tight">{greeting}</h3>
          </div>
          <div className="rounded-md border border-border bg-card p-3 shadow-sm">
            <p className="text-[10px] font-semibold">
              {t("settings:accent.previewMain.quickActionTitle", "Ação rápida")}
            </p>
            <p className="mt-1 text-[9px] text-muted-foreground">
              {t(
                "settings:accent.previewMain.quickActionDescription",
                "Comece uma nova experiência.",
              )}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-primary px-2 py-1 text-[9px] font-semibold text-primary-foreground">
                {t("settings:accent.previewMain.primaryAction", "Criar agora")}
              </span>
              <span className="rounded bg-secondary px-2 py-1 text-[9px] font-semibold text-secondary-foreground">
                {t(
                  "settings:accent.previewMain.secondaryAction",
                  "Ver detalhes",
                )}
              </span>
            </div>
            <div className="mt-3 flex items-center justify-between text-[9px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                {t("settings:accent.previewMain.switch", "Ativo")}
                <span className="flex h-3.5 w-6 justify-end rounded-full bg-primary p-0.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-primary-foreground" />
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="flex h-3.5 w-3.5 items-center justify-center rounded border border-primary bg-primary text-primary-foreground">
                  <span className="h-1.5 w-2.5 rotate-[-45deg] border-b border-l border-current" />
                </span>
                {t("settings:accent.previewMain.checkbox", "Confirmado")}
              </span>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                <span className="block h-full w-[68%] rounded-full bg-primary" />
              </span>
              <span className="font-mono text-[9px] text-muted-foreground">
                68%
              </span>
            </div>
          </div>
        </main>
      </div>
    </section>
  );
}
