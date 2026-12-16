import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Check } from "lucide-react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  cn,
} from "@meetstack/ui";
import { LANGUAGE_OPTIONS, type SupportedLanguage } from "../../i18n/index.js";
import { useUserPreferences } from "../../context/UserPreferencesContext.js";
import { useUserQuickSettings } from "../../context/UserQuickSettingsContext.js";

export function LanguagePreferencesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const { preferences, updatePreferences } = useUserPreferences();
  const { showToast } = useUserQuickSettings();

  const [draft, setDraft] = useState<SupportedLanguage>(preferences.language);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(preferences.language);
      setError(null);
    }
  }, [open, preferences.language]);

  const handleSave = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    const result = await updatePreferences(
      { language: draft },
      { strict: true },
    );
    setSaving(false);
    if (!result.ok) {
      setError(
        result.error ||
          t(
            "settings:quickSettings.saveError",
            "Não foi possível salvar a preferência.",
          ),
      );
      return;
    }
    showToast(t("settings:quickSettings.languageSaved", "Idioma atualizado."));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-[calc(100%-2rem)] max-w-[420px] max-h-[90dvh] overflow-y-auto"
        data-testid="quick-language-dialog"
      >
        <DialogHeader>
          <DialogTitle>
            {t("settings:quickSettings.languageTitle", "Idioma da interface")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "settings:quickSettings.languageDesc",
              "Escolha o idioma exibido no MeetStack e na documentação.",
            )}
          </DialogDescription>
        </DialogHeader>

        <div
          role="radiogroup"
          aria-label={t(
            "settings:quickSettings.languageTitle",
            "Idioma da interface",
          )}
          className="space-y-2"
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const selected = draft === opt.code;
            const codeBadge = opt.code === "pt-BR" ? "PT-BR" : "EN";
            return (
              <button
                key={opt.code}
                type="button"
                role="radio"
                aria-checked={selected}
                data-testid={`quick-language-option-${opt.code}`}
                onClick={() => setDraft(opt.code)}
                className={cn(
                  "flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-primary bg-primary/10 text-primary font-semibold"
                    : "border-border bg-card text-foreground hover:bg-accent/50",
                )}
              >
                <span className="flex items-center gap-3">
                  <img
                    src={opt.flagSrc}
                    alt=""
                    aria-hidden="true"
                    className="h-4 w-6 rounded-[2px] object-cover ring-1 ring-black/10"
                  />
                  <span className="text-sm">{opt.label}</span>
                  <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                    {codeBadge}
                  </span>
                </span>
                {selected && <Check className="h-4 w-4 text-primary" />}
              </button>
            );
          })}
        </div>

        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
          >
            {error}
          </p>
        )}

        <DialogFooter className="gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() => onOpenChange(false)}
            data-testid="quick-language-cancel-btn"
          >
            {t("common:cancel", "Cancelar")}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={() => void handleSave()}
            data-testid="quick-language-save-btn"
          >
            {saving
              ? t("settings:saveStatus.saving", "Salvando...")
              : t("settings:workspace.save", "Salvar alterações")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
