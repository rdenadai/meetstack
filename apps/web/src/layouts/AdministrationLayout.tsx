import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  AdminHeader,
  type AdminBreadcrumb,
} from "../components/admin/AdminHeader.js";

interface AdministrationLayoutProps {
  sidebarContent: ReactNode;
  mobileSidebarContent?: ReactNode;
  sidebarCollapsed: boolean;
  onToggleSidebarCollapse: () => void;
  mobileSidebarOpen: boolean;
  onMobileSidebarOpenChange: (open: boolean) => void;
  breadcrumbs: AdminBreadcrumb[];
  onOpenSearch: () => void;
  children: ReactNode;
}

export function AdministrationLayout({
  sidebarContent,
  mobileSidebarContent,
  sidebarCollapsed,
  onToggleSidebarCollapse,
  mobileSidebarOpen,
  onMobileSidebarOpenChange,
  breadcrumbs,
  onOpenSearch,
  children,
}: AdministrationLayoutProps) {
  const { t } = useTranslation(["settings", "navigation"]);

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onMobileSidebarOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileSidebarOpen, onMobileSidebarOpenChange]);

  return (
    <div
      data-testid="administration-layout"
      className="min-h-[100dvh] w-full flex bg-background text-foreground selection:bg-primary/20 selection:text-primary overflow-x-clip"
    >
      {/* Desktop Full-Height Left-Anchored Admin Sidebar */}
      <aside
        data-testid="admin-desktop-sidebar"
        className={`hidden lg:flex flex-col sticky top-0 h-[100dvh] shrink-0 border-r border-border transition-[width] duration-200 motion-reduce:transition-none ${
          sidebarCollapsed ? "w-16" : "w-[264px]"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileSidebarOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("navigation:openMenu", "Abrir menu de navegação")}
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => onMobileSidebarOpenChange(false)}
          />
          <div className="relative z-10 w-[280px] max-w-[85vw] h-[100dvh] flex flex-col bg-card border-r border-border shadow-xl">
            {mobileSidebarContent || sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <AdminHeader
          breadcrumbs={breadcrumbs}
          onOpenSearch={onOpenSearch}
          onOpenMobileSidebar={() => onMobileSidebarOpenChange(true)}
          onToggleSidebarCollapse={onToggleSidebarCollapse}
        />

        <main className="flex-1 min-w-0 w-full px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </main>
      </div>
    </div>
  );
}
