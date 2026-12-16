import { ThemeStudioDialog } from "../theme-studio/ThemeStudioDialog.js";

/** @deprecated Use the unified ThemeStudioDialog. Kept for compatibility. */
export function AccentColorDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <ThemeStudioDialog
      open={open}
      initialTab="colors"
      legacyTestId="quick-accent-dialog"
      onOpenChange={onOpenChange}
    />
  );
}
