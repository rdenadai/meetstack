import { useEffect, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import {
  Globe,
  KeyRound,
  LogOut,
  Palette,
  Settings,
  SlidersHorizontal,
  SunMoon,
  UserRound,
} from "lucide-react";
import { Badge, cn } from "@meetstack/ui";
import { getThemeFamilyDefinition } from "../../lib/theme-registry.js";
import { useUserPreferences } from "../../context/UserPreferencesContext.js";
import {
  useUserQuickSettings,
  type QuickSettingsModalId,
} from "../../context/UserQuickSettingsContext.js";

export interface UserAccountMenuProps {
  id: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collapsed: boolean;
  user: {
    name: string;
    email: string;
    avatarKey?: string | null;
    effectiveRoleLabel: string;
  };
  busy: boolean;
  onNavigateSettings: () => void;
  onLogout: () => void;
  triggerRef: RefObject<HTMLButtonElement | null>;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (!first) return "U";
  if (parts.length === 1 || !last) return first.slice(0, 2).toUpperCase();
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

export function UserAccountMenu({
  id,
  open,
  onOpenChange,
  collapsed,
  user,
  busy,
  onNavigateSettings,
  onLogout,
  triggerRef,
}: UserAccountMenuProps) {
  const { t, i18n } = useTranslation(["navigation", "settings", "common"]);
  const { preferences, resolvedAppearance } = useUserPreferences();
  const { openModal } = useUserQuickSettings();
  const isPortuguese = i18n.resolvedLanguage?.startsWith("pt") ?? true;

  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (open) {
      setActiveIndex(0);
      requestAnimationFrame(() => {
        itemRefs.current[0]?.focus();
      });
    }
  }, [open]);

  if (!open) return null;

  const languageBadge = preferences.language === "pt-BR" ? "PT-BR" : "EN";
  const modeLabel =
    resolvedAppearance.appearanceMode === "light"
      ? t("settings:appearance.themes.light", "Claro")
      : resolvedAppearance.appearanceMode === "dark"
        ? t("settings:appearance.themes.dark", "Escuro")
        : t("settings:appearance.themes.system", "Sistema");
  const familyDefinition = getThemeFamilyDefinition(
    resolvedAppearance.themeFamily,
  );
  const familyLabel = isPortuguese
    ? familyDefinition.name["pt-BR"]
    : familyDefinition.name.en;
  const themeLabel = `${familyLabel} · ${modeLabel}`;
  const densityLabel =
    resolvedAppearance.density === "compact"
      ? t("settings:appearance.densities.compact", "Compacta")
      : resolvedAppearance.density === "spacious"
        ? t("settings:appearance.densities.spacious", "Espaçosa")
        : t("settings:appearance.densities.comfortable", "Confortável");
  const currentAccent = resolvedAppearance.accentColor;

  const openQuickModal = (modalId: QuickSettingsModalId) => {
    onOpenChange(false);
    openModal(modalId, triggerRef.current);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const items = itemRefs.current.filter(
      (el): el is HTMLButtonElement => el !== null && !el.disabled,
    );
    if (items.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      const next = (activeIndex + 1) % items.length;
      setActiveIndex(next);
      items[next]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const next = (activeIndex - 1 + items.length) % items.length;
      setActiveIndex(next);
      items[next]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
      items[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      const last = items.length - 1;
      setActiveIndex(last);
      items[last]?.focus();
    }
  };

  const registerRef = (idx: number) => (el: HTMLButtonElement | null) => {
    itemRefs.current[idx] = el;
  };

  return (
    <div
      id={`${id}-profile`}
      role="menu"
      aria-label={t("navigation:userMenu.label", "Menu da conta")}
      data-testid="user-account-menu"
      onKeyDown={handleKeyDown}
      className={cn(
        "absolute z-[60] w-[280px] max-w-[calc(100vw-1.5rem)] rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl animate-in fade-in-0 zoom-in-95 duration-150",
        collapsed ? "bottom-2 left-full ml-2" : "bottom-full left-3 mb-2",
      )}
    >
      {/* Account Identity Header */}
      <div className="flex items-center gap-2.5 px-2.5 py-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-primary/20 bg-primary/10 text-xs font-bold text-primary">
          {user.avatarKey ? (
            <img
              src={user.avatarKey}
              alt=""
              className="h-full w-full object-cover"
            />
          ) : (
            getInitials(user.name)
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold" title={user.name}>
            {user.name}
          </div>
          <div
            className="truncate text-xs text-muted-foreground"
            title={user.email}
          >
            {user.email}
          </div>
          <div className="mt-1">
            <Badge
              variant="secondary"
              className="text-[10px] px-1.5 py-0 font-medium"
              data-testid="user-menu-role-badge"
            >
              {user.effectiveRoleLabel}
            </Badge>
          </div>
        </div>
      </div>

      <div className="my-1 border-t border-border" />

      {/* Group: Minha conta */}
      <div
        role="group"
        aria-label={t("navigation:userMenu.accountGroup", "Minha conta")}
      >
        <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t("navigation:userMenu.accountGroup", "Minha conta")}
        </div>
        <button
          ref={registerRef(0)}
          type="button"
          role="menuitem"
          data-testid="user-menu-profile"
          onClick={() => openQuickModal("profile")}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <UserRound className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="truncate">
            {t("navigation:userMenu.profile", "Meu perfil")}
          </span>
        </button>
        <button
          ref={registerRef(1)}
          type="button"
          role="menuitem"
          data-testid="user-menu-password"
          onClick={() => openQuickModal("password")}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <KeyRound className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="truncate">
            {t("navigation:userMenu.changePassword", "Alterar senha")}
          </span>
        </button>
      </div>

      <div className="my-1 border-t border-border" />

      {/* Group: Personalização */}
      <div
        role="group"
        aria-label={t(
          "navigation:userMenu.personalizationGroup",
          "Personalização",
        )}
      >
        <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {t("navigation:userMenu.personalizationGroup", "Personalização")}
        </div>
        <button
          ref={registerRef(2)}
          type="button"
          role="menuitem"
          data-testid="user-menu-language"
          onClick={() => openQuickModal("language")}
          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Globe className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="truncate">
              {t("navigation:userMenu.language", "Idioma")}
            </span>
          </span>
          <span
            className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground"
            data-testid="user-menu-language-value"
          >
            {languageBadge}
          </span>
        </button>
        <button
          ref={registerRef(3)}
          type="button"
          role="menuitem"
          data-testid="user-menu-appearance"
          onClick={() => openQuickModal("appearance")}
          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <SunMoon className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="truncate">
              {t("navigation:userMenu.appearance", "Aparência")}
            </span>
          </span>
          <span
            className="shrink-0 text-xs text-muted-foreground"
            data-testid="user-menu-appearance-value"
          >
            {themeLabel}
          </span>
        </button>
        <button
          ref={registerRef(4)}
          type="button"
          role="menuitem"
          data-testid="user-menu-accent"
          onClick={() => openQuickModal("accent")}
          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Palette className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="truncate">
              {t("navigation:userMenu.accentColor", "Cor de destaque")}
            </span>
          </span>
          <span
            aria-hidden="true"
            data-testid="user-menu-accent-swatch"
            className="h-3.5 w-3.5 shrink-0 rounded-full ring-1 ring-foreground/20"
            style={{ backgroundColor: currentAccent }}
          />
        </button>
        <button
          ref={registerRef(5)}
          type="button"
          role="menuitem"
          data-testid="user-menu-interface"
          onClick={() => openQuickModal("interface")}
          className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <SlidersHorizontal className="h-4 w-4 shrink-0 text-muted-foreground" />
            <span className="truncate">
              {t("navigation:userMenu.interface", "Interface")}
            </span>
          </span>
          <span
            className="shrink-0 text-xs text-muted-foreground"
            data-testid="user-menu-interface-value"
          >
            {densityLabel}
          </span>
        </button>
      </div>

      <div className="my-1 border-t border-border" />

      {/* Group: Geral */}
      <div
        role="group"
        aria-label={t("navigation:userMenu.generalGroup", "Geral")}
      >
        <button
          ref={registerRef(6)}
          type="button"
          role="menuitem"
          data-testid="user-menu-all-settings"
          onClick={() => {
            onOpenChange(false);
            onNavigateSettings();
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Settings className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="truncate">
            {t("navigation:userMenu.allSettings", "Todas as configurações")}
          </span>
        </button>
      </div>

      <div className="my-1 border-t border-border" />

      {/* Group: Sessão */}
      <div
        role="group"
        aria-label={t("navigation:userMenu.sessionGroup", "Sessão")}
      >
        <button
          ref={registerRef(7)}
          type="button"
          role="menuitem"
          disabled={busy}
          data-testid="user-menu-logout"
          onClick={() => void onLogout()}
          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-destructive transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
        >
          <LogOut className="h-4 w-4 shrink-0" />
          <span className="truncate">
            {t("navigation:signOut", "Sair da conta")}
          </span>
        </button>
      </div>
    </div>
  );
}
