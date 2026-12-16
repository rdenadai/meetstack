import { cn } from "@meetstack/ui";
import type { AccentColor, ThemeFamily } from "@meetstack/contracts";
import { getAccentCssVariables } from "../../lib/accent-tokens.js";
import type { ThemeVariant } from "../../lib/theme-registry.js";

export function ThemeFamilyThumbnail({
  family,
  variant,
  accentColor,
}: {
  family: ThemeFamily;
  variant: ThemeVariant;
  accentColor: AccentColor;
}) {
  const accentVars = getAccentCssVariables(accentColor, variant);
  return (
    <div
      data-theme-family={family}
      data-preview-theme={variant}
      style={accentVars}
      className={cn(
        "flex h-[72px] overflow-hidden rounded-md border border-border bg-background",
        variant === "dark" && "dark",
      )}
      aria-hidden="true"
    >
      <div className="flex w-8 flex-col gap-1 border-r border-sidebar-border bg-sidebar p-1.5">
        <span className="h-1.5 w-1.5 rounded-full bg-primary" />
        <span className="h-1 w-full rounded bg-muted-foreground/25" />
        <span className="h-3 w-full rounded bg-selected" />
        <span className="h-1 w-4/5 rounded bg-muted-foreground/20" />
        <span className="h-1 w-3/5 rounded bg-muted-foreground/20" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col bg-background">
        <div className="flex h-3.5 items-center border-b border-border bg-card px-1.5">
          <span className="h-1 w-8 rounded bg-muted-foreground/25" />
        </div>
        <div className="flex flex-1 flex-col gap-1.5 p-1.5">
          <div className="flex items-center justify-between">
            <span className="h-1.5 w-10 rounded bg-foreground/70" />
            <span className="h-3 w-8 rounded bg-primary" />
          </div>
          <div className="flex-1 rounded border border-border bg-card p-1.5">
            <span className="block h-1 w-3/4 rounded bg-muted-foreground/30" />
            <span className="mt-1 block h-1 w-1/2 rounded bg-muted-foreground/20" />
            <span className="mt-1.5 block h-1.5 w-1/3 rounded bg-primary/70" />
          </div>
        </div>
      </div>
    </div>
  );
}
