import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@meetstack/ui";
import { PasswordChangeForm } from "../settings/PasswordChangeForm.js";
import { useUserQuickSettings } from "../../context/UserQuickSettingsContext.js";

export function ChangePasswordDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const { showToast } = useUserQuickSettings();
  const [resetTrigger, setResetTrigger] = useState(0);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setResetTrigger((n) => n + 1);
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        className="w-[calc(100%-2rem)] max-w-[460px] max-h-[90dvh] overflow-y-auto"
        data-testid="quick-password-dialog"
      >
        <DialogHeader>
          <DialogTitle>
            {t("settings:quickSettings.passwordTitle", "Alterar senha")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "settings:quickSettings.passwordDesc",
              "Atualize a senha da sua conta. Outras sessões serão encerradas por segurança.",
            )}
          </DialogDescription>
        </DialogHeader>

        <PasswordChangeForm
          mode="dialog"
          resetTrigger={resetTrigger}
          onCancel={() => handleOpenChange(false)}
          onSuccess={() => {
            showToast(
              t(
                "settings:accountSecurity.passwordChanged",
                "Senha alterada com sucesso. Sua sessão atual foi renovada e outras sessões foram encerradas.",
              ),
            );
            handleOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
