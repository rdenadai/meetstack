import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { CheckCircle2, Mail, Shield } from "lucide-react";
import { Badge, Button, Input, studioFetch } from "@meetstack/ui";
import { useCapabilities } from "../../context/CapabilitiesContext.js";
import { SettingsRow, SettingsSection } from "./SettingsPrimitives.js";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return "U";
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

export interface ProfileFormProps {
  mode?: "panel" | "dialog";
  onSuccess?: () => void;
  onCancel?: () => void;
}

export function ProfileForm({
  mode = "panel",
  onSuccess,
  onCancel,
}: ProfileFormProps) {
  const { t } = useTranslation(["settings", "common"]);
  const { authUser, authRoles, refreshAuth } = useCapabilities();

  const [name, setName] = useState(authUser?.name ?? "");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (authUser) {
      setName(authUser.name);
    }
  }, [authUser]);

  if (!authUser) return null;

  const trimmedName = name.trim();
  const isDirty = trimmedName !== authUser.name;
  const isNameValid = trimmedName.length >= 2 && trimmedName.length <= 160;

  const handleSave = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!isNameValid || !isDirty || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await studioFetch("/api/auth/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmedName }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        if (res.status === 401) {
          throw new Error(
            t(
              "settings:quickSettings.sessionExpired",
              "Sua sessão expirou. Faça login novamente para continuar.",
            ),
          );
        }
        throw new Error(
          err.error ||
            t(
              "settings:profile.saveError",
              "Não foi possível atualizar o perfil.",
            ),
        );
      }
      await refreshAuth();
      window.dispatchEvent(new Event("meetstack:auth-session-changed"));
      window.dispatchEvent(new Event("meetstack:auth-changed"));
      setFeedback({
        type: "success",
        message: t("settings:profile.saved", "Perfil atualizado com sucesso."),
      });
      onSuccess?.();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : t(
                "settings:profile.saveError",
                "Não foi possível atualizar o perfil.",
              ),
      });
    } finally {
      setSaving(false);
    }
  };

  if (mode === "dialog") {
    return (
      <form
        onSubmit={(e) => void handleSave(e)}
        className="space-y-4"
        data-testid="quick-profile-form"
      >
        <div className="flex items-center gap-3.5 rounded-xl border border-border bg-muted/30 p-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/25 bg-primary/15 text-sm font-bold text-primary">
            {authUser.avatarKey ? (
              <img
                src={authUser.avatarKey}
                alt={authUser.name}
                className="h-full w-full object-cover"
              />
            ) : (
              getInitials(authUser.name)
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate text-sm font-semibold text-foreground">
                {authUser.name}
              </span>
              {authRoles.length > 0 ? (
                authRoles.map((r) => (
                  <Badge
                    key={r.id}
                    variant="secondary"
                    className="gap-1 text-[10px]"
                  >
                    <Shield className="h-2.5 w-2.5" />
                    {r.displayName}
                  </Badge>
                ))
              ) : (
                <Badge variant="secondary" className="text-[10px] uppercase">
                  {authUser.role}
                </Badge>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              <span className="font-mono text-[11px] text-primary">
                @{authUser.username}
              </span>
              <span aria-hidden="true">·</span>
              <Mail className="h-3 w-3 shrink-0" />
              <span className="truncate">{authUser.email}</span>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <label
              htmlFor="quick-profile-name"
              className="text-xs font-medium text-foreground"
            >
              {t("settings:profile.nameLabel", "Nome completo")}
            </label>
            <Input
              id="quick-profile-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={160}
              disabled={saving}
              data-testid="profile-name-input"
              className="h-9 text-sm"
            />
            {!isNameValid && trimmedName.length > 0 && (
              <p className="text-[11px] text-destructive">
                {t(
                  "settings:profile.nameValidation",
                  "O nome deve ter entre 2 e 160 caracteres.",
                )}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="quick-profile-email"
              className="text-xs font-medium text-foreground"
            >
              {t("settings:profile.emailLabel", "E-mail")}
            </label>
            <Input
              id="quick-profile-email"
              value={authUser.email}
              readOnly
              disabled
              data-testid="profile-email-input"
              className="h-9 bg-muted/50 text-sm"
            />
            <p className="text-[11px] text-muted-foreground">
              {t(
                "settings:profile.emailReadOnly",
                "Identificador principal da conta (somente leitura).",
              )}
            </p>
          </div>
        </div>

        {feedback && (
          <div
            role={feedback.type === "error" ? "alert" : "status"}
            className={
              feedback.type === "success"
                ? "flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-600 dark:text-emerald-400"
                : "rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            }
          >
            {feedback.type === "success" && (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
          {onCancel && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={onCancel}
              data-testid="quick-profile-cancel-btn"
            >
              {t("common:cancel", "Cancelar")}
            </Button>
          )}
          <Button
            type="submit"
            size="sm"
            disabled={!isDirty || !isNameValid || saving}
            data-testid="profile-save-btn"
          >
            {saving
              ? t("settings:saveStatus.saving", "Salvando...")
              : t("settings:workspace.save", "Salvar alterações")}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="space-y-6">
      <SettingsSection
        title={t("settings:profile.personalTitle", "Informações pessoais")}
        description={t(
          "settings:profile.personalDesc",
          "Atualize seu nome de exibição. O e-mail é gerenciado pela administração do workspace.",
        )}
        scope="USER"
      >
        <SettingsRow
          title={t("settings:profile.nameLabel", "Nome completo")}
          description={t(
            "settings:profile.nameHelp",
            "Exibido na barra lateral, sessões e registros administrativos.",
          )}
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full sm:w-72 h-8 text-xs"
            maxLength={160}
            data-testid="profile-name-input"
          />
        </SettingsRow>

        <SettingsRow
          title={t("settings:profile.emailLabel", "E-mail")}
          description={t(
            "settings:profile.emailReadOnly",
            "Identificador principal da conta (somente leitura).",
          )}
        >
          <Input
            value={authUser.email}
            readOnly
            disabled
            className="w-full sm:w-72 h-8 text-xs bg-muted/50"
            data-testid="profile-email-input"
          />
        </SettingsRow>
      </SettingsSection>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <div className="text-xs">
          {feedback ? (
            <span
              className={
                feedback.type === "success"
                  ? "text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5"
                  : "text-destructive"
              }
            >
              {feedback.type === "success" && (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )}
              {feedback.message}
            </span>
          ) : isDirty ? (
            <span className="text-muted-foreground">
              {t("settings:workspace.pendingChanges", "Alterações não salvas")}
            </span>
          ) : null}
        </div>
        <div className="flex items-center gap-2">
          {isDirty && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setName(authUser.name);
                setFeedback(null);
              }}
              className="text-xs"
            >
              {t("settings:workspace.discard", "Descartar")}
            </Button>
          )}
          <Button
            size="sm"
            disabled={!isDirty || !isNameValid || saving}
            onClick={() => void handleSave()}
            data-testid="profile-save-btn"
            className="text-xs"
          >
            {saving
              ? t("settings:saveStatus.saving", "Salvando...")
              : t("settings:workspace.save", "Salvar alterações")}
          </Button>
        </div>
      </div>
    </div>
  );
}
