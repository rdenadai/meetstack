import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Activity,
  Building2,
  DatabaseBackup,
  History,
  Info,
  Layers,
  LayoutGrid,
  Lock,
  Palette,
  Shield,
  Users,
} from "lucide-react";
import { Button, cn } from "@meetstack/ui";
import type {
  InfrastructureReport,
  SettingsCategoryId,
  SettingsRegistryItem,
} from "@meetstack/contracts";
import { useCapabilities } from "../context/CapabilitiesContext.js";
import { AdministrationLayout } from "../layouts/AdministrationLayout.js";
import { AdminSidebar, type AdminNavGroup } from "./admin/AdminSidebar.js";
import { AdminSearchDialog } from "./admin/AdminSearchDialog.js";
import { ModuleManagerView } from "./ModuleManagerView.js";
import { SettingsOverviewPanel } from "./settings/SettingsPersonalPanels.js";
import {
  AboutSystemPanel,
  AuditLogPanel,
  InfrastructureCenterPanel,
  SecurityAdminPanel,
  WorkspaceBrandingPanel,
  WorkspaceSettingsPanel,
} from "./settings/SettingsAdminPanels.js";
import { UsersAdminPanel } from "./settings/UsersAdminPanel.js";
import { RolesAdminPanel } from "./settings/RolesAdminPanel.js";
import { DataRecoveryPanel } from "./settings/DataRecoveryPanel.js";
import { hasAnyAdminCapability } from "../lib/admin-navigation.js";

const VALID_CATEGORIES: SettingsCategoryId[] = [
  "overview",
  "workspace",
  "branding",
  "users",
  "roles",
  "security",
  "modules",
  "infrastructure",
  "data-recovery",
  "audit",
  "about",
];

const FORM_LAYOUT_CATEGORIES: ReadonlySet<SettingsCategoryId> = new Set([
  "workspace",
  "branding",
  "security",
]);

const DATA_LAYOUT_CATEGORIES: ReadonlySet<SettingsCategoryId> = new Set([
  "users",
  "roles",
  "modules",
  "audit",
]);

interface SettingsRouteState {
  category: SettingsCategoryId;
  userId: string | null;
  roleSubMode: "list" | "create" | "view" | "edit";
  roleId: string | null;
}

function parseSettingsRouteFromUrl(): SettingsRouteState {
  if (typeof window === "undefined") {
    return {
      category: "overview",
      userId: null,
      roleSubMode: "list",
      roleId: null,
    };
  }
  const path = window.location.pathname.replace(/\/+$/, "");
  const usersDetail = path.match(/^\/(?:settings|admin)\/users\/([^/]+)$/i);
  if (usersDetail?.[1]) {
    return {
      category: "users",
      userId: decodeURIComponent(usersDetail[1]),
      roleSubMode: "list",
      roleId: null,
    };
  }
  if (/^\/(?:settings|admin)\/roles\/new$/i.test(path)) {
    return {
      category: "roles",
      userId: null,
      roleSubMode: "create",
      roleId: null,
    };
  }
  const roleEdit = path.match(/^\/(?:settings|admin)\/roles\/([^/]+)\/edit$/i);
  if (roleEdit?.[1]) {
    return {
      category: "roles",
      userId: null,
      roleSubMode: "edit",
      roleId: decodeURIComponent(roleEdit[1]),
    };
  }
  const roleView = path.match(/^\/(?:settings|admin)\/roles\/([^/]+)$/i);
  if (roleView?.[1]) {
    return {
      category: "roles",
      userId: null,
      roleSubMode: "view",
      roleId: decodeURIComponent(roleView[1]),
    };
  }
  const match = path.match(/^\/(?:settings|admin)\/([a-z-]+)$/i);
  const candidate = match?.[1]?.toLowerCase() as SettingsCategoryId | undefined;
  if (candidate && VALID_CATEGORIES.includes(candidate)) {
    return {
      category: candidate,
      userId: null,
      roleSubMode: "list",
      roleId: null,
    };
  }
  return {
    category: "overview",
    userId: null,
    roleSubMode: "list",
    roleId: null,
  };
}

export function SettingsView({
  onReturnToWorkspace,
}: {
  onReturnToWorkspace?: () => void;
} = {}) {
  const { t } = useTranslation(["settings", "common"]);
  const {
    isAllowed,
    hasPermission,
    authUser,
    permissionsStatus,
    permissionsError,
    refreshAuth,
  } = useCapabilities();

  const [routeState, setRouteState] = useState<SettingsRouteState>(
    parseSettingsRouteFromUrl,
  );
  const activeCategory = routeState.category;
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [registryItems, setRegistryItems] = useState<SettingsRegistryItem[]>(
    [],
  );
  const [infraSummary, setInfraSummary] = useState<InfrastructureReport | null>(
    null,
  );

  const isAdmin = authUser?.role === "admin";
  const canManageModules =
    hasPermission("modules.manage") || isAllowed("feature_flags", false);
  const canReadUsers = hasPermission("users.read");
  const canReadRoles = hasPermission("roles.read");
  const canManageSettings = hasPermission("settings.manage") || isAdmin;
  const canViewAudit = hasPermission("audit.read");
  const hasAdminAccess = hasAnyAdminCapability(
    hasPermission,
    authUser,
    isAllowed,
  );

  useEffect(() => {
    const onPopState = () => {
      setRouteState(parseSettingsRouteFromUrl());
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("popstate", onPopState);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    fetch("/api/settings/registry", {
      credentials: "include",
    })
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{ items: SettingsRegistryItem[] }>)
          : null,
      )
      .then((data) => {
        if (data) setRegistryItems(data.items);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (
      !canManageSettings ||
      (activeCategory !== "infrastructure" && activeCategory !== "overview")
    ) {
      return;
    }
    fetch("/api/settings/infrastructure", { credentials: "include" })
      .then((res) =>
        res.ok ? (res.json() as Promise<InfrastructureReport>) : null,
      )
      .then((data) => {
        if (data) setInfraSummary(data);
      })
      .catch(() => {});
  }, [activeCategory, canManageSettings]);

  const navigateSettingsPath = (targetPath: string) => {
    if (
      typeof window !== "undefined" &&
      window.location.pathname !== targetPath
    ) {
      window.history.pushState({}, "", targetPath);
    }
    setRouteState(parseSettingsRouteFromUrl());
  };

  const selectCategory = (cat: SettingsCategoryId) => {
    const targetPath = cat === "overview" ? "/settings" : `/settings/${cat}`;
    if (
      typeof window !== "undefined" &&
      window.location.pathname !== targetPath
    ) {
      window.history.pushState({ category: cat }, "", targetPath);
    }
    setRouteState({
      category: cat,
      userId: null,
      roleSubMode: "list",
      roleId: null,
    });
  };

  const navGroups: AdminNavGroup[] = useMemo(
    () => [
      {
        id: "overview",
        label: t("settings:groups.home", "Geral"),
        items: [
          {
            id: "overview",
            label: t("settings:nav.overview", "Visão geral"),
            icon: LayoutGrid,
            visible: true,
          },
        ],
      },
      {
        id: "workspace",
        label: t("settings:groups.workspace", "Workspace"),
        items: [
          {
            id: "workspace",
            label: t("settings:nav.workspace", "Informações gerais"),
            icon: Building2,
            visible: canManageSettings,
          },
          {
            id: "branding",
            label: t("settings:nav.branding", "Identidade visual"),
            icon: Palette,
            visible: canManageSettings,
          },
        ],
      },
      {
        id: "identity",
        label: t("settings:groups.identity", "Identidade e acesso"),
        items: [
          {
            id: "users",
            label: t("settings:nav.users", "Usuários"),
            icon: Users,
            visible: canReadUsers,
          },
          {
            id: "roles",
            label: t("settings:nav.roles", "Perfis e permissões"),
            icon: Shield,
            visible: canReadRoles,
          },
          {
            id: "security",
            label: t("settings:nav.security", "Segurança e sessões"),
            icon: Lock,
            visible: canManageSettings,
          },
        ],
      },
      {
        id: "system",
        label: t("settings:groups.system", "Administração do sistema"),
        items: [
          {
            id: "modules",
            label: t("settings:nav.modules", "Módulos e funcionalidades"),
            icon: Layers,
            testId: "settings-tab-modules",
            visible: canManageModules,
          },
          {
            id: "infrastructure",
            label: t("settings:nav.infrastructure", "Infraestrutura"),
            icon: Activity,
            visible: canManageSettings,
          },
          {
            id: "data-recovery",
            label: t("settings:nav.dataRecovery", "Dados e recuperação"),
            icon: DatabaseBackup,
            visible: canManageSettings,
          },
          {
            id: "audit",
            label: t("settings:nav.audit", "Auditoria"),
            icon: History,
            visible: canViewAudit,
          },
        ],
      },
      {
        id: "info",
        label: t("settings:groups.info", "Informações"),
        items: [
          {
            id: "about",
            label: t("settings:nav.about", "Sobre o MeetStack"),
            icon: Info,
            visible: hasAdminAccess,
          },
        ],
      },
    ],
    [
      t,
      canManageSettings,
      canReadUsers,
      canReadRoles,
      canManageModules,
      canViewAudit,
      hasAdminAccess,
    ],
  );

  const allowedCategories = useMemo(() => {
    const set = new Set<SettingsCategoryId>();
    for (const g of navGroups) {
      for (const item of g.items) {
        if (item.visible) set.add(item.id);
      }
    }
    return set;
  }, [navGroups]);

  const activeItemLabel = useMemo(() => {
    for (const g of navGroups) {
      const found = g.items.find((i) => i.id === activeCategory);
      if (found) return found.label;
    }
    return t("settings:adminCenter.badge", "Admin Center");
  }, [navGroups, activeCategory, t]);

  const breadcrumbs = useMemo(() => {
    const root = {
      label: t("settings:adminCenter.badge", "Admin Center"),
      onClick:
        activeCategory !== "overview"
          ? () => selectCategory("overview")
          : undefined,
    };
    if (activeCategory === "overview") return [root];
    return [root, { label: activeItemLabel }];
  }, [activeCategory, activeItemLabel, t]);

  const handleReturn = () => {
    if (onReturnToWorkspace) {
      onReturnToWorkspace();
      return;
    }
    window.history.pushState({}, "", "/");
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  const handleOpenDocs = () => {
    window.history.pushState({}, "", "/docs");
    window.dispatchEvent(new PopStateEvent("popstate"));
  };

  const sidebarNode = (isMobileDrawer = false) => (
    <AdminSidebar
      groups={navGroups}
      activeCategory={activeCategory}
      collapsed={sidebarCollapsed}
      isMobileDrawer={isMobileDrawer}
      onSelectCategory={selectCategory}
      onOpenDocs={handleOpenDocs}
      onReturnToWorkspace={handleReturn}
      onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      onCloseMobile={() => setMobileSidebarOpen(false)}
    />
  );

  const containerClass = FORM_LAYOUT_CATEGORIES.has(activeCategory)
    ? "max-w-[960px] mx-auto w-full"
    : DATA_LAYOUT_CATEGORIES.has(activeCategory)
      ? "max-w-none w-full"
      : "max-w-7xl mx-auto w-full";

  return (
    <AdministrationLayout
      sidebarContent={sidebarNode(false)}
      mobileSidebarContent={sidebarNode(true)}
      sidebarCollapsed={sidebarCollapsed}
      onToggleSidebarCollapse={() => setSidebarCollapsed((c) => !c)}
      mobileSidebarOpen={mobileSidebarOpen}
      onMobileSidebarOpenChange={setMobileSidebarOpen}
      breadcrumbs={breadcrumbs}
      onOpenSearch={() => setSearchOpen(true)}
    >
      <div
        className={cn(
          containerClass,
          "space-y-6 animate-in fade-in-0 duration-150",
        )}
        data-testid="settings-workspace"
      >
        {permissionsStatus === "unavailable" && (
          <div
            className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
            data-testid="settings-permissions-unavailable-banner"
          >
            <div>
              <span className="font-semibold text-foreground">
                {t(
                  "settings:permissionsUnavailableTitle",
                  "Não foi possível verificar suas permissões administrativas.",
                )}
              </span>{" "}
              <span className="text-muted-foreground">
                {permissionsError ?? "Serviço temporariamente indisponível."}
              </span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void refreshAuth()}
              className="h-7 text-xs self-start sm:self-center"
              data-testid="settings-permissions-retry-btn"
            >
              {t("common:retry", "Tentar novamente")}
            </Button>
          </div>
        )}

        {permissionsStatus === "loading" ? (
          <div
            className="rounded-xl border border-border bg-card p-6 text-xs text-muted-foreground"
            data-testid="settings-admin-loading"
          >
            {t("settings:loadingPermissions", "Verificando permissões...")}
          </div>
        ) : permissionsStatus === "unauthorized" || !authUser ? (
          <div
            className="rounded-xl border border-border bg-card p-8 text-center space-y-3"
            data-testid="settings-admin-unauthorized"
          >
            <p className="text-sm font-semibold text-foreground">
              {t("settings:adminAuthTitle", "Autenticação necessária")}
            </p>
            <p className="text-xs text-muted-foreground">
              {t(
                "settings:adminAuthDesc",
                "Entre com uma conta autorizada para acessar o Admin Center.",
              )}
            </p>
            <Button size="sm" variant="outline" onClick={handleReturn}>
              {t("settings:adminCenter.backToWorkspace", "Voltar ao workspace")}
            </Button>
          </div>
        ) : !hasAdminAccess ? (
          <div
            className="rounded-xl border border-border bg-card p-8 text-center space-y-3"
            data-testid="settings-admin-forbidden"
          >
            <p className="text-sm font-semibold text-foreground">
              {t(
                "settings:adminForbiddenTitle",
                "Acesso administrativo restrito",
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              {t(
                "settings:adminForbiddenDesc",
                "Sua conta não possui permissões administrativas. Utilize o menu do usuário para gerenciar suas preferências pessoais.",
              )}
            </p>
            <Button size="sm" variant="outline" onClick={handleReturn}>
              {t("settings:adminCenter.backToWorkspace", "Voltar ao workspace")}
            </Button>
          </div>
        ) : (
          <>
            {activeCategory === "overview" && (
              <SettingsOverviewPanel
                onSelectCategory={selectCategory}
                infraSummary={infraSummary}
                canManageModules={canManageModules}
              />
            )}
            {activeCategory === "workspace" && <WorkspaceSettingsPanel />}
            {activeCategory === "branding" && <WorkspaceBrandingPanel />}
            {activeCategory === "users" && (
              <UsersAdminPanel
                selectedUserId={routeState.userId}
                onNavigatePath={navigateSettingsPath}
              />
            )}
            {activeCategory === "roles" && (
              <RolesAdminPanel
                subMode={routeState.roleSubMode}
                selectedRoleId={routeState.roleId}
                onNavigatePath={navigateSettingsPath}
              />
            )}
            {activeCategory === "security" && <SecurityAdminPanel />}
            {activeCategory === "modules" && (
              <ModuleManagerView onNavigatePath={navigateSettingsPath} />
            )}
            {activeCategory === "infrastructure" && (
              <InfrastructureCenterPanel />
            )}
            {activeCategory === "data-recovery" && <DataRecoveryPanel />}
            {activeCategory === "audit" && <AuditLogPanel />}
            {activeCategory === "about" && <AboutSystemPanel />}
          </>
        )}
      </div>

      <AdminSearchDialog
        open={searchOpen}
        onOpenChange={setSearchOpen}
        items={registryItems}
        allowedCategories={allowedCategories}
        onSelect={(cat) => selectCategory(cat)}
      />
    </AdministrationLayout>
  );
}

export default SettingsView;
