import { useTranslation } from "react-i18next";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@meetstack/ui";
import { ProfileForm } from "../settings/ProfileForm.js";
import { useUserQuickSettings } from "../../context/UserQuickSettingsContext.js";

export function UserProfileDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation(["settings", "common"]);
  const { showToast } = useUserQuickSettings();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="w-[calc(100%-2rem)] max-w-[460px] max-h-[90dvh] overflow-y-auto"
        data-testid="quick-profile-dialog"
      >
        <DialogHeader>
          <DialogTitle>
            {t("settings:quickSettings.profileTitle", "Meu perfil")}
          </DialogTitle>
          <DialogDescription>
            {t(
              "settings:quickSettings.profileDesc",
              "Atualize suas informações pessoais sem sair da página atual.",
            )}
          </DialogDescription>
        </DialogHeader>

        <ProfileForm
          mode="dialog"
          onCancel={() => onOpenChange(false)}
          onSuccess={() => {
            showToast(
              t("settings:profile.saved", "Perfil atualizado com sucesso."),
            );
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
