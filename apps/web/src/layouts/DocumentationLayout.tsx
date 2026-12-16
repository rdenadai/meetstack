import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  DocumentationHeader,
  type DocumentationBreadcrumb,
} from "../components/docs/DocumentationHeader.js";

interface DocumentationLayoutProps {
  returnPath: string;
  onSelectHome: () => void;
  onReturnToWorkspace: (path: string) => void;
  onOpenSearch: () => void;
  sidebarContent: ReactNode;
  sidebarCollapsed?: boolean;
  onToggleSidebarCollapse?: () => void;
  breadcrumbs?: DocumentationBreadcrumb[];
  mobileSidebarOpen?: boolean;
  onMobileSidebarOpenChange?: (open: boolean) => void;
  mobileSidebarContent?: ReactNode;
  children: ReactNode;
}

export function DocumentationLayout({
  returnPath,
  onSelectHome,
  onReturnToWorkspace,
  onOpenSearch,
  sidebarContent,
  sidebarCollapsed = false,
  onToggleSidebarCollapse,
  breadcrumbs = [],
  mobileSidebarOpen = false,
  onMobileSidebarOpenChange,
  mobileSidebarContent,
  children,
}: DocumentationLayoutProps) {
  const { t } = useTranslation(["docs"]);

  useEffect(() => {
    if (!mobileSidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onMobileSidebarOpenChange?.(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileSidebarOpen, onMobileSidebarOpenChange]);

  return (
    <div
      data-testid="documentation-layout"
      className="min-h-[100dvh] w-full flex bg-background text-foreground selection:bg-primary/20 selection:text-primary overflow-x-clip"
    >
      <a
        href="#docs-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground focus:shadow-lg"
      >
        {t("docs:skipToContent", "Ir para o conteúdo principal")}
      </a>

      {/* Region 1: Desktop Full-Height Left-Anchored Sidebar */}
      <aside
        data-testid="docs-desktop-sidebar"
        className={`hidden lg:flex flex-col sticky top-0 h-[100dvh] shrink-0 border-r border-sidebar-border bg-sidebar transition-[width] duration-200 motion-reduce:transition-none ${
          sidebarCollapsed ? "w-16" : "w-[272px]"
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile / Tablet Drawer */}
      {mobileSidebarOpen && (mobileSidebarContent || sidebarContent) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t("docs:openSidebar", "Abrir menu da documentação")}
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div
            className="fixed inset-0 bg-background/80 backdrop-blur-sm"
            onClick={() => onMobileSidebarOpenChange?.(false)}
          />
          <div className="relative z-10 w-[280px] max-w-[85vw] h-[100dvh] flex flex-col bg-card border-r border-border shadow-xl">
            {mobileSidebarContent || sidebarContent}
          </div>
        </div>
      )}

      {/* Region 2: Documentation Main */}
      <div className="flex-1 min-w-0 flex flex-col">
        <DocumentationHeader
          returnPath={returnPath}
          onSelectHome={onSelectHome}
          onReturnToWorkspace={onReturnToWorkspace}
          onOpenSearch={onOpenSearch}
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebarCollapse={onToggleSidebarCollapse}
          breadcrumbs={breadcrumbs}
          onOpenMobileSidebar={() => onMobileSidebarOpenChange?.(true)}
        />

        <main
          id="docs-main-content"
          tabIndex={-1}
          className="flex-1 min-w-0 w-full px-4 sm:px-6 lg:px-10 py-6 lg:py-8 focus:outline-none"
        >
          {children}
        </main>

        <footer className="border-t border-border/50 py-4 px-4 sm:px-6 lg:px-10 text-xs text-muted-foreground">
          {t(
            "docs:footerNote",
            "MeetStack Documentation · Local-First & Open Source",
          )}
        </footer>
      </div>
    </div>
  );
}
