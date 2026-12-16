import { Monitor, Moon, Sun } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge, cn } from "@meetstack/ui";
import type { ThemePreference } from "@meetstack/contracts";
import { useTheme } from "../../context/ThemeContext.js";

export interface ThemeSelectorCardsProps {
  value: ThemePreference;
  onChange: (theme: ThemePreference) => void;
  testIdPrefix?: string;
}

export function ThemeSelectorCards({
  value,
  onChange,
  testIdPrefix = "theme-card",
}: ThemeSelectorCardsProps) {
  const { t } = useTranslation("settings");
  const { themeFamily } = useTheme();

  const themeCards: {
    value: ThemePreference;
    label: string;
    icon: typeof Sun;
  }[] = [
    {
      value: "light",
      label: t("settings:appearance.themes.light", "Claro"),
      icon: Sun,
    },
    {
      value: "dark",
      label: t("settings:appearance.themes.dark", "Escuro"),
      icon: Moon,
    },
    {
      value: "system",
      label: t("settings:appearance.themes.system", "Sistema"),
      icon: Monitor,
    },
  ];

  const previewSurface = (dark: boolean) => (
    <div
      data-theme-family={themeFamily}
      className={cn(
        "flex h-16 flex-col justify-between rounded-lg border border-border bg-background p-2",
        dark && "dark",
      )}
    >
      <div className="flex items-center gap-1">
        <span className="h-2 w-2 rounded-full bg-primary" />
        <span className="h-1.5 w-8 rounded bg-foreground/20" />
      </div>
      <div className="flex h-6 items-center gap-1.5 rounded border border-border bg-card p-1">
        <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
        <span className="h-1.5 w-12 rounded bg-foreground/25" />
      </div>
    </div>
  );

  return (
    <div
      role="radiogroup"
      aria-label={t("settings:appearance.themeTitle", "Tema da interface")}
      className="grid grid-cols-1 gap-3 sm:grid-cols-3"
    >
      {themeCards.map((card) => {
        const Icon = card.icon;
        const selected = value === card.value;
        return (
          <button
            key={card.value}
            type="button"
            role="radio"
            aria-checked={selected}
            data-testid={`${testIdPrefix}-${card.value}`}
            onClick={() => onChange(card.value)}
            className={cn(
              "rounded-xl border p-3 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card",
              selected
                ? "border-primary bg-selected/60"
                : "border-border bg-card hover:bg-accent/40",
            )}
          >
            <div className="mb-2.5">
              {card.value === "system" ? (
                <div className="grid grid-cols-2 gap-1">
                  {previewSurface(false)}
                  {previewSurface(true)}
                </div>
              ) : (
                previewSurface(card.value === "dark")
              )}
            </div>

            <div className="flex items-center justify-between gap-1">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Icon className="h-3.5 w-3.5 text-muted-foreground" />
                {card.label}
              </span>
              {selected && (
                <Badge
                  variant="outline"
                  className="border-primary/20 bg-primary/10 px-1.5 py-0 text-[10px] text-primary"
                >
                  {t("settings:active", "Ativo")}
                </Badge>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
