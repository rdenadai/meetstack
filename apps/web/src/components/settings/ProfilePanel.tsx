import { useTranslation } from "react-i18next";
import { KeyRound, Mail, Shield, User as UserIcon } from "lucide-react";
import { Badge, Button } from "@meetstack/ui";
import { ProfileForm } from "./ProfileForm.js";
import { useCapabilities } from "../../context/CapabilitiesContext.js";
import { useUserPreferences } from "../../context/UserPreferencesContext.js";
import { formatRegionalDateTime } from "../../lib/regional-format.js";
import {
  AuthenticationGate,
  requestGlobalLogin,
} from "../AuthenticationGate.js";
import { SettingsRow, SettingsSection } from "./SettingsPrimitives.js";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return "U";
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

export function ProfilePanel({
  onOpenSecurity,
}: {
  onOpenSecurity?: () => void;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const { authUser, authRoles, authLoading } = useCapabilities();
  const { preferences } = useUserPreferences();

  if (authLoading) {
    return (
      <div className="space-y-4" data-testid="profile-loading">
        <div className="h-24 rounded-xl border border-border bg-card animate-pulse" />
        <div className="h-44 rounded-xl border border-border bg-card animate-pulse" />
      </div>
    );
  }

  if (!authUser) {
    return (
      <AuthenticationGate
        title={t(
          "settings:profile.authTitle",
          "Entre para gerenciar seu perfil",
        )}
        description={t(
          "settings:profile.authDesc",
          "Faça login com sua conta MeetStack para visualizar e editar suas informações pessoais.",
        )}
        icon={UserIcon}
        onLogin={() => requestGlobalLogin("/settings/profile")}
      />
    );
  }

  return (
    <div className="space-y-6" data-testid="settings-profile-panel">
      {/* Identity Header Card */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-xl border border-border bg-card">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-full bg-primary/15 text-primary border border-primary/25 flex items-center justify-center text-sm font-bold shrink-0">
            {getInitials(authUser.name)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-semibold text-foreground truncate">
                {authUser.name}
              </span>
              <Badge variant="secondary" className="text-[10px] uppercase">
                {authUser.role}
              </Badge>
              <Badge
                variant="outline"
                className="text-[10px] border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10"
              >
                {authUser.status === "active"
                  ? t("settings:profile.statusActive", "Ativo")
                  : authUser.status}
              </Badge>
            </div>
            <div className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5 truncate">
              <Mail className="w-3 h-3 shrink-0" />
              <span className="truncate">{authUser.email}</span>
            </div>
          </div>
        </div>
        {onOpenSecurity && (
          <Button
            variant="outline"
            size="sm"
            onClick={onOpenSecurity}
            className="text-xs gap-1.5 shrink-0 self-start sm:self-center"
          >
            <KeyRound className="w-3.5 h-3.5" />
            {t("settings:profile.openSecurity", "Segurança da conta")}
          </Button>
        )}
      </div>

      {/* Personal Information */}
      <ProfileForm mode="panel" />

      {/* Access & Session Info (Read-only) */}
      <SettingsSection
        title={t("settings:profile.accessTitle", "Informações de acesso")}
        description={t(
          "settings:profile.accessDesc",
          "Perfis atribuídos e metadados de acesso da sua conta.",
        )}
        scope="USER"
      >
        <SettingsRow
          title={t("settings:profile.assignedRoles", "Perfis de acesso")}
          description={t(
            "settings:profile.assignedRolesHelp",
            "Somente administradores autorizados podem alterar perfis.",
          )}
        >
          <div className="flex flex-wrap gap-1.5">
            {authRoles.length > 0 ? (
              authRoles.map((r) => (
                <Badge
                  key={r.id}
                  variant="secondary"
                  className="text-[11px] gap-1"
                >
                  <Shield className="w-3 h-3" />
                  {r.displayName}
                </Badge>
              ))
            ) : (
              <Badge variant="secondary" className="text-[11px] uppercase">
                {authUser.role}
              </Badge>
            )}
          </div>
        </SettingsRow>

        <SettingsRow title={t("settings:profile.workspace", "Workspace")}>
          <span className="text-xs font-medium text-foreground">
            MeetStack Workspace (global)
          </span>
        </SettingsRow>

        <SettingsRow title={t("settings:profile.lastLogin", "Último acesso")}>
          <span className="text-xs text-muted-foreground">
            {authUser.lastLoginAt
              ? formatRegionalDateTime(authUser.lastLoginAt, preferences)
              : t("settings:profile.neverLogged", "Sessão atual")}
          </span>
        </SettingsRow>
      </SettingsSection>
    </div>
  );
}
