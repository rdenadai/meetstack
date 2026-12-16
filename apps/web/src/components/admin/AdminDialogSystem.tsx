import type { ReactNode } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Card,
  cn,
} from "@meetstack/ui";

export type AdminDialogSize = "sm" | "md" | "lg" | "xl" | "fullscreen";

const SIZE_CLASSES: Record<AdminDialogSize, string> = {
  sm: "max-w-[440px]",
  md: "max-w-[540px]",
  lg: "max-w-[820px]",
  xl: "max-w-[1040px]",
  fullscreen:
    "max-w-[calc(100vw-2rem)] h-[calc(100dvh-2rem)] sm:max-w-[1040px] sm:h-auto",
};

export function AdminDialog({
  open,
  onOpenChange,
  size = "md",
  testId,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  size?: AdminDialogSize;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid={testId}
        className={cn(
          "flex flex-col gap-0 p-0 w-[calc(100%-1.5rem)] max-h-[90dvh] overflow-hidden",
          SIZE_CLASSES[size],
        )}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function AdminDialogHeader({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <DialogHeader className="shrink-0 border-b border-border px-6 py-4 pr-12 text-left">
      <DialogTitle className="text-base font-semibold tracking-tight">
        {title}
      </DialogTitle>
      {description && (
        <DialogDescription className="text-xs text-muted-foreground mt-1">
          {description}
        </DialogDescription>
      )}
      {children}
    </DialogHeader>
  );
}

export function AdminDialogBody({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "flex-1 min-h-0 overflow-y-auto px-6 py-4 space-y-4",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function AdminDialogFooter({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <DialogFooter
      className={cn(
        "shrink-0 border-t border-border bg-muted/20 px-6 py-3 gap-2",
        className,
      )}
    >
      {children}
    </DialogFooter>
  );
}

export function AdminPageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-foreground truncate">
          {title}
        </h1>
        {description && (
          <p className="text-xs text-muted-foreground mt-1">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  );
}

export function AdminStatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: "default" | "success" | "warning" | "danger";
}) {
  const toneClass =
    tone === "success"
      ? "text-emerald-600 dark:text-emerald-400"
      : tone === "warning"
        ? "text-amber-600 dark:text-amber-400"
        : tone === "danger"
          ? "text-destructive"
          : "text-foreground";

  return (
    <Card className="p-4 border border-border bg-card space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-muted-foreground">
          {label}
        </span>
        {Icon && <Icon className="h-3.5 w-3.5 text-muted-foreground/80" />}
      </div>
      <div
        className={cn(
          "text-xl font-bold tracking-tight tabular-nums",
          toneClass,
        )}
      >
        {value}
      </div>
      {hint && <div className="text-[11px] text-muted-foreground">{hint}</div>}
    </Card>
  );
}
