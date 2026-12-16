import { useTranslation } from "react-i18next";
import { KeyRound, LogOut, ShieldAlert } from "lucide-react";
import { Button, Card, MeetStackLogo, studioFetch } from "@meetstack/ui";
import { PasswordChangeForm } from "./settings/PasswordChangeForm.js";
import { useCapabilities } from "../context/CapabilitiesContext.js";

export function MustChangePasswordGate() {
  const { t } = useTranslation(["settings", "navigation"]);
  const { authUser, refreshAuth, refreshCapabilities } = useCapabilities();

  const handleLogout = async () => {
    await studioFetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    }).catch(() => {});
    await refreshAuth();
    await refreshCapabilities();
    window.dispatchEvent(new Event("meetstack:auth-session-changed"));
    window.dispatchEvent(new Event("meetstack:auth-changed"));
  };

  return (
    <div
      data-testid="must-change-password-gate"
      className="min-h-screen flex items-center justify-center bg-background p-4 sm:p-6"
    >
      <Card className="w-full max-w-md border border-border bg-card p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <MeetStackLogo size="sm" variant="compact" />
            <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span className="text-xs font-semibold uppercase tracking-wider">
                {t(
                  "settings:accountSecurity.passwordChangeRequiredBadge",
                  "Alteração obrigatória de senha",
                )}
              </span>
            </div>
            <h1 className="text-lg font-bold tracking-tight text-foreground">
              {t(
                "settings:accountSecurity.passwordChangeRequiredTitle",
                "Defina uma nova senha para continuar",
              )}
            </h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {authUser?.name
                ? `${authUser.name} (@${authUser.username}) — `
                : ""}
              {t(
                "settings:accountSecurity.passwordChangeRequiredDesc",
                "Sua conta exige a definição de uma nova senha pessoal antes de acessar o MeetStack.",
              )}
            </p>
          </div>
          <KeyRound className="h-5 w-5 text-primary shrink-0" />
        </div>

        <PasswordChangeForm
          mode="dialog"
          onSuccess={() => {
            void refreshAuth();
            void refreshCapabilities();
          }}
        />

        <div className="border-t border-border pt-3 flex justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => void handleLogout()}
            className="text-xs gap-1.5 text-muted-foreground hover:text-destructive"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t("navigation:signOut", "Sair da conta")}
          </Button>
        </div>
      </Card>
    </div>
  );
}
