import { ThemeStudioDialog } from "../theme-studio/ThemeStudioDialog.js";

/** @deprecated Use the unified ThemeStudioDialog. Kept for compatibility. */
export function AppearancePreferencesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <ThemeStudioDialog
      open={open}
      initialTab="themes"
      onOpenChange={onOpenChange}
    />
  );
}
