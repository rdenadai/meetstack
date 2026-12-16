import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Laptop, LogOut, Shield, Trash2 } from "lucide-react";
import { Badge, Button, studioFetch } from "@meetstack/ui";
import { PasswordChangeForm } from "./PasswordChangeForm.js";
import type { AuthSessionInfo } from "@meetstack/contracts";
import { useCapabilities } from "../../context/CapabilitiesContext.js";
import { useUserPreferences } from "../../context/UserPreferencesContext.js";
import { formatRegionalDateTime } from "../../lib/regional-format.js";
import {
  AuthenticationGate,
  requestGlobalLogin,
} from "../AuthenticationGate.js";
import { SettingsRow, SettingsSection } from "./SettingsPrimitives.js";

export function AccountSecurityPanel() {
  const { t } = useTranslation(["settings", "common"]);
  const { authUser, authLoading } = useCapabilities();
  const { preferences } = useUserPreferences();

  const [sessions, setSessions] = useState<AuthSessionInfo[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    if (!authUser) return;
    setSessionsLoading(true);
    try {
      const res = await fetch("/api/auth/sessions", { credentials: "include" });
      if (res.ok) {
        const data = (await res.json()) as { sessions: AuthSessionInfo[] };
        setSessions(data.sessions ?? []);
      }
    } catch {
      // ignore
    } finally {
      setSessionsLoading(false);
    }
  }, [authUser]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  if (authLoading) {
    return (
      <div className="space-y-4">
        <div className="h-44 rounded-xl border border-border bg-card animate-pulse" />
        <div className="h-44 rounded-xl border border-border bg-card animate-pulse" />
      </div>
    );
  }

  if (!authUser) {
    return (
      <AuthenticationGate
        title={t(
          "settings:accountSecurity.authTitle",
          "Entre para gerenciar a segurança da conta",
        )}
        description={t(
          "settings:accountSecurity.authDesc",
          "Faça login para alterar sua senha e gerenciar sessões ativas.",
        )}
        icon={Shield}
        onLogin={() => requestGlobalLogin("/settings/account-security")}
      />
    );
  }

  const handleRevokeSession = async (sessionId: string) => {
    setRevokingId(sessionId);
    try {
      const res = await studioFetch(`/api/auth/sessions/${sessionId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await loadSessions();
      }
    } finally {
      setRevokingId(null);
    }
  };

  const handleRevokeOthers = async () => {
    setRevokingId("all-others");
    try {
      const res = await studioFetch("/api/auth/sessions?keepCurrent=true", {
        method: "DELETE",
      });
      if (res.ok) {
        await loadSessions();
      }
    } finally {
      setRevokingId(null);
    }
  };

  return (
    <div className="space-y-6" data-testid="settings-account-security-panel">
      {/* Security policy and guidance */}
      <SettingsSection
        title={t(
          "settings:accountSecurity.guidelinesTitle",
          "Requisitos e diretrizes de segurança",
        )}
        description={t(
          "settings:accountSecurity.guidelinesDesc",
          "Política aplicada pelo servidor e boas práticas recomendadas para sua conta.",
        )}
        scope="SYSTEM"
      >
        <SettingsRow
          title={t(
            "settings:accountSecurity.requirementLength",
            "Comprimento da senha",
          )}
          description={t(
            "settings:accountSecurity.requirementLengthDesc",
            "A senha deve ter no mínimo 12 e no máximo 128 caracteres. Esse é o único requisito obrigatório validado pelo servidor.",
          )}
        >
          <span className="text-xs font-medium text-muted-foreground tabular-nums">
            12–128
          </span>
        </SettingsRow>
        <SettingsRow
          title={t(
            "settings:accountSecurity.requirementComplexity",
            "Complexidade",
          )}
          description={t(
            "settings:accountSecurity.requirementComplexityDesc",
            "Não há exigência de maiúsculas, números ou símbolos. Prefira uma frase-senha longa, única e que não seja reutilizada em outros serviços.",
          )}
        >
          <span className="text-xs text-muted-foreground">
            {t("settings:accountSecurity.notRequired", "Não exigida")}
          </span>
        </SettingsRow>
        <SettingsRow
          title={t(
            "settings:accountSecurity.requirementRotation",
            "Troca de senha",
          )}
          description={t(
            "settings:accountSecurity.requirementRotationDesc",
            "A alteração exige a senha atual. Não existe expiração automática de senha no sistema.",
          )}
        />
        <SettingsRow
          title={t(
            "settings:accountSecurity.requirementSessions",
            "Sessões e acesso",
          )}
          description={t(
            "settings:accountSecurity.requirementSessionsDesc",
            "Encerre sessões que você não reconhece. Operações administrativas passam pela validação de privilégios (RBAC) e ficam registradas na auditoria.",
          )}
        />
      </SettingsSection>

      {/* Password Change */}
      <PasswordChangeForm
        mode="panel"
        onSuccess={() => {
          void loadSessions();
        }}
      />

      {/* Active Sessions */}
      <SettingsSection
        title={t("settings:accountSecurity.sessionsTitle", "Sessões ativas")}
        description={t(
          "settings:accountSecurity.sessionsDesc",
          "Dispositivos e navegadores autenticados com sua conta.",
        )}
        scope="USER"
      >
        <div className="p-4 space-y-3">
          {sessionsLoading ? (
            <div className="h-16 rounded-lg bg-muted/40 animate-pulse" />
          ) : sessions.length === 0 ? (
            <div className="text-xs text-muted-foreground py-2">
              {t(
                "settings:accountSecurity.noSessions",
                "Nenhuma sessão ativa encontrada.",
              )}
            </div>
          ) : (
            <div className="space-y-2">
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg border border-border bg-background/60"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Laptop className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-medium text-foreground truncate max-w-xs">
                          {s.userAgent || "Navegador / Cliente HTTP"}
                        </span>
                        {s.current && (
                          <Badge
                            variant="secondary"
                            className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20"
                          >
                            {t(
                              "settings:accountSecurity.currentSession",
                              "Atual",
                            )}
                          </Badge>
                        )}
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {s.ipAddress ? `IP: ${s.ipAddress} • ` : ""}
                        {t(
                          "settings:accountSecurity.lastSeen",
                          "Última atividade",
                        )}
                        : {formatRegionalDateTime(s.lastSeenAt, preferences)}
                      </div>
                    </div>
                  </div>
                  {!s.current && (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={revokingId === s.id}
                      onClick={() => void handleRevokeSession(s.id)}
                      className="text-xs text-destructive hover:text-destructive gap-1 self-start sm:self-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {t("settings:accountSecurity.revoke", "Encerrar")}
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          {sessions.filter((s) => !s.current).length > 0 && (
            <div className="pt-2 flex justify-end">
              <Button
                variant="outline"
                size="sm"
                disabled={revokingId === "all-others"}
                onClick={() => void handleRevokeOthers()}
                className="text-xs gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                {t(
                  "settings:accountSecurity.revokeOthers",
                  "Encerrar outras sessões",
                )}
              </Button>
            </div>
          )}
        </div>
      </SettingsSection>
    </div>
  );
}
