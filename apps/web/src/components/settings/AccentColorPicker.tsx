import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { Check, RotateCcw } from "lucide-react";
import { Button } from "@meetstack/ui";
import {
  ACCENT_COLOR_VALUES,
  type AccentColor,
  type SupportedLanguage,
} from "@meetstack/contracts";
import {
  ACCENT_COLOR_LABELS,
  DEFAULT_ACCENT_COLOR,
  getSwatchPresentation,
} from "../../lib/accent-tokens.js";
import { useTheme } from "../../context/ThemeContext.js";

export interface AccentColorPickerProps {
  value: string;
  language?: SupportedLanguage;
  onChange: (color: AccentColor) => void;
  onReset?: () => void;
  /** True when the effective color is inherited from workspace/system. */
  inherited?: boolean;
  inheritedColor?: AccentColor;
  onInherit?: () => void;
  /** Kept for callers from the previous picker API. */
  showRichPreview?: boolean;
  showPreview?: boolean;
  showHeader?: boolean;
}

export function AccentColorPicker({
  value,
  language,
  onChange,
  onReset,
  inherited = false,
  inheritedColor,
  onInherit,
  showRichPreview,
  showPreview,
  showHeader = true,
}: AccentColorPickerProps) {
  const { t, i18n } = useTranslation("settings");
  const { resolvedTheme } = useTheme();
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeLang =
    language ?? (i18n.resolvedLanguage?.startsWith("pt") ? "pt-BR" : "en");
  const normalizedValue = value.toLowerCase();
  const previewVisible = showPreview ?? showRichPreview ?? true;
  const selectedColor: AccentColor =
    ACCENT_COLOR_VALUES.find((color) => color === normalizedValue) ??
    DEFAULT_ACCENT_COLOR;
  const selectedIndex = Math.max(0, ACCENT_COLOR_VALUES.indexOf(selectedColor));
  const selectedLabel = selectedColor
    ? t(
        `settings:accent.colors.${ACCENT_COLOR_LABELS[selectedColor].key}`,
        activeLang === "pt-BR"
          ? ACCENT_COLOR_LABELS[selectedColor].pt
          : ACCENT_COLOR_LABELS[selectedColor].en,
      )
    : activeLang === "pt-BR"
      ? "Padrão MeetStack"
      : "MeetStack Default";
  const previewTheme = resolvedTheme === "dark" ? "dark" : "light";
  const inheritedLabel =
    inheritedColor && ACCENT_COLOR_LABELS[inheritedColor]
      ? t(
          `settings:accent.colors.${ACCENT_COLOR_LABELS[inheritedColor].key}`,
          activeLang === "pt-BR"
            ? ACCENT_COLOR_LABELS[inheritedColor].pt
            : ACCENT_COLOR_LABELS[inheritedColor].en,
        )
      : selectedLabel;
  const inheritedSwatch = getSwatchPresentation(
    inheritedColor ?? selectedColor,
    previewTheme,
  );

  const moveSelection = (index: number) => {
    const nextIndex =
      (index + ACCENT_COLOR_VALUES.length) % ACCENT_COLOR_VALUES.length;
    const nextColor = ACCENT_COLOR_VALUES[nextIndex]!;
    onChange(nextColor);
    buttonRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="space-y-4" data-testid="accent-color-picker">
      {showHeader && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold text-foreground">
            {t("settings:accent.paletteTitle", "Paleta de cores")}
          </p>
          <p
            className="truncate text-xs font-medium text-muted-foreground"
            data-testid="accent-selected-name"
          >
            {selectedLabel}
            {inherited
              ? ` · ${t("settings:accent.inheritedShort", "herdando do workspace")}`
              : ""}
          </p>
        </div>
      )}

      <div
        role="radiogroup"
        className="space-y-3"
        aria-label={t(
          "settings:accent.paletteTitle",
          activeLang === "pt-BR" ? "Paleta de cores" : "Color palette",
        )}
      >
        {onInherit && (
          <button
            type="button"
            role="radio"
            aria-checked={inherited}
            data-testid="accent-color-inherit"
            onClick={onInherit}
            className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
              inherited
                ? "border-primary bg-selected/60 text-foreground"
                : "border-border bg-card text-foreground hover:bg-accent/50"
            }`}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full ring-1 ring-foreground/15"
                style={{ backgroundColor: inheritedSwatch.fill }}
              >
                {inherited && (
                  <Check
                    className="h-3 w-3 stroke-[2.75]"
                    style={{ color: inheritedSwatch.foreground }}
                  />
                )}
              </span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-medium">
                  {t(
                    "settings:accent.inheritWorkspace",
                    "Herdar padrão do workspace",
                  )}
                </span>
                <span className="block truncate text-[11px] text-muted-foreground">
                  {inheritedLabel}
                </span>
              </span>
            </span>
            {inherited && (
              <Check
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
            )}
          </button>
        )}

        <div className="grid grid-cols-3 min-[380px]:grid-cols-4 sm:grid-cols-5 gap-x-2 gap-y-3">
          {ACCENT_COLOR_VALUES.map((color, index) => {
            const selected = !inherited && selectedColor === color;
            const entry = ACCENT_COLOR_LABELS[color];
            const label = t(
              `settings:accent.colors.${entry.key}`,
              activeLang === "pt-BR" ? entry.pt : entry.en,
            );
            const swatch = getSwatchPresentation(color, previewTheme);

            return (
              <button
                key={color}
                ref={(element) => {
                  buttonRefs.current[index] = element;
                }}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={label}
                title={label}
                tabIndex={index === selectedIndex ? 0 : -1}
                data-testid={`accent-color-${color.slice(1)}`}
                onClick={() => onChange(color)}
                onKeyDown={(event) => {
                  let nextIndex: number | null = null;
                  if (event.key === "ArrowRight" || event.key === "ArrowDown") {
                    nextIndex = index + 1;
                  } else if (
                    event.key === "ArrowLeft" ||
                    event.key === "ArrowUp"
                  ) {
                    nextIndex = index - 1;
                  } else if (event.key === "Home") {
                    nextIndex = 0;
                  } else if (event.key === "End") {
                    nextIndex = ACCENT_COLOR_VALUES.length - 1;
                  }
                  if (nextIndex !== null) {
                    event.preventDefault();
                    moveSelection(nextIndex);
                  }
                }}
                className="group flex min-w-0 flex-col items-center gap-1.5 rounded-md px-1 py-0.5 text-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full border-2 p-[3px] transition-all duration-150 ${selected ? "" : "border-transparent group-hover:scale-105"}`}
                  style={selected ? { borderColor: swatch.ring } : undefined}
                >
                  <span
                    className="flex h-full w-full items-center justify-center rounded-full ring-1 ring-foreground/15 transition-transform duration-150"
                    style={{ backgroundColor: swatch.fill }}
                  >
                    {selected && (
                      <Check
                        className="h-3.5 w-3.5 stroke-[2.75] animate-in zoom-in-75 fade-in-0 duration-150"
                        style={{ color: swatch.foreground }}
                      />
                    )}
                  </span>
                </span>
                <span
                  className={`text-center text-[11px] leading-tight transition-colors duration-150 ${selected ? "font-semibold text-foreground" : "text-muted-foreground group-hover:text-foreground"}`}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {previewVisible && (
        <div className="space-y-3 rounded-lg border border-border bg-muted/25 p-3">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-foreground">
                {t("settings:accent.previewTitle", "Pré-visualização")}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {t(
                  "settings:accent.previewDesc",
                  "Seleções, foco e ações primárias usam esta cor.",
                )}
              </p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() =>
                onReset ? onReset() : onChange(DEFAULT_ACCENT_COLOR)
              }
              data-testid="accent-color-reset-btn"
              className="h-7 shrink-0 gap-1 px-2 text-[11px]"
            >
              <RotateCcw className="h-3 w-3" />
              {t("settings:accent.restoreDefault", "Restaurar padrão")}
            </Button>
          </div>
          <div className="flex items-center justify-between gap-3 border-t border-border/60 pt-2">
            <span className="inline-flex items-center gap-2 rounded-md bg-accent px-2.5 py-1.5 text-xs font-semibold text-foreground">
              <span className="h-2 w-2 rounded-full bg-primary" />
              {t("settings:accent.previewSidebarItem", "Item ativo da sidebar")}
            </span>
            <span className="inline-flex h-7 items-center rounded-md bg-primary px-2.5 text-[11px] font-semibold text-primary-foreground">
              {t("settings:accent.previewButton", "Botão primário")}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
