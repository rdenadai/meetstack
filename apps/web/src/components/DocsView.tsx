import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  APP_VERSION,
  DOC_CATEGORIES,
  getDocContent,
  getDocsForLocale,
  resolveDocSlug,
  type DocEntry,
} from "../docs/registry.js";
import {
  buildDocPath,
  getWorkspaceReturnPath,
  parseDocsLocation,
} from "../lib/docs-navigation.js";
import { DocumentationLayout } from "../layouts/DocumentationLayout.js";
import type { NavRoute } from "./Sidebar.js";
import { DocsArticleLayout } from "./docs/DocsArticleLayout.js";
import { DocsHome } from "./docs/DocsHome.js";
import { DocsSearchDialog } from "./docs/DocsSearchDialog.js";
import { DocsSidebar } from "./docs/DocsSidebar.js";
import type { DocumentationBreadcrumb } from "./docs/DocumentationHeader.js";

const SIDEBAR_COLLAPSED_KEY = "meetstack_docs_sidebar_collapsed_v2";

interface DocsViewProps {
  onNavigate?: (route: NavRoute) => void;
  onReturnToWorkspace?: (path: string) => void;
}

export function DocsView({ onNavigate, onReturnToWorkspace }: DocsViewProps) {
  const { i18n, t } = useTranslation(["docs", "common"]);
  const lang: "pt-BR" | "en" = i18n.language?.startsWith("en") ? "en" : "pt-BR";
  const docs = useMemo(() => getDocsForLocale(lang), [lang]);

  const initialLoc = useMemo(() => {
    if (typeof window === "undefined") {
      return {
        slug: null,
        category: null,
        hash: "",
        canonicalPath: "/docs",
        needsRedirect: false,
      };
    }
    return parseDocsLocation(
      window.location.pathname,
      window.location.search,
      window.location.hash,
      docs,
    );
  }, [docs]);

  const [selectedSlug, setSelectedSlug] = useState<string | null>(
    initialLoc.slug,
  );
  const [activeHash, setActiveHash] = useState<string>(initialLoc.hash);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "true";
    } catch {
      return false;
    }
  });
  const [returnPath] = useState<string>(() => getWorkspaceReturnPath());
  const [docState, setDocState] = useState<{
    content: string;
    actualLang: "pt-BR" | "en";
    isFallback: boolean;
    loading: boolean;
  }>({
    content: "",
    actualLang: lang,
    isFallback: false,
    loading: false,
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(sidebarCollapsed));
    } catch {
      // ignore storage errors
    }
  }, [sidebarCollapsed]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const loc = parseDocsLocation(
      window.location.pathname,
      window.location.search,
      window.location.hash,
      docs,
    );
    if (loc.needsRedirect && loc.canonicalPath) {
      window.history.replaceState({}, "", loc.canonicalPath);
    }
  }, [docs]);

  useEffect(() => {
    const onPopState = () => {
      const next = parseDocsLocation(
        window.location.pathname,
        window.location.search,
        window.location.hash,
        docs,
      );
      setSelectedSlug(next.slug);
      setActiveHash(next.hash);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [docs]);

  const activeDoc: DocEntry | null = useMemo(() => {
    if (!selectedSlug) return null;
    return docs.find((d) => d.slug === selectedSlug) || docs[0] || null;
  }, [docs, selectedSlug]);

  useEffect(() => {
    if (!activeDoc) return;
    let cancelled = false;
    setDocState((prev) => ({ ...prev, loading: true }));
    getDocContent(activeDoc.slug, lang).then((res) => {
      if (!cancelled) {
        setDocState({
          content: res.content,
          actualLang: res.actualLang,
          isFallback: res.isFallback,
          loading: false,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeDoc, lang]);

  const handleSelectDoc = (slug: string, hash?: string) => {
    const resolved = resolveDocSlug(slug);
    const targetDoc = docs.find((d) => d.slug === resolved);
    const category = targetDoc?.category ?? "getting-started";
    setSelectedSlug(resolved);
    setActiveHash(hash || "");
    setMobileSidebarOpen(false);
    if (typeof window !== "undefined") {
      const nextPath = buildDocPath(category, resolved, hash);
      window.history.pushState({}, "", nextPath);
      if (hash) {
        setTimeout(() => {
          const el = document.getElementById(hash);
          el?.scrollIntoView({ behavior: "auto", block: "start" });
        }, 80);
      } else {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    }
  };

  const handleSelectHome = () => {
    setSelectedSlug(null);
    setActiveHash("");
    setMobileSidebarOpen(false);
    if (typeof window !== "undefined") {
      window.history.pushState({}, "", "/docs");
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  };

  const handleReturn = (path: string) => {
    setMobileSidebarOpen(false);
    if (onReturnToWorkspace) {
      onReturnToWorkspace(path);
    } else {
      onNavigate?.("catalog");
    }
  };

  const { prevDoc, nextDoc, relatedDocs } = useMemo(() => {
    if (!activeDoc) {
      return { prevDoc: null, nextDoc: null, relatedDocs: [] };
    }
    const idx = docs.findIndex((d) => d.slug === activeDoc.slug);
    const prev = idx > 0 ? docs[idx - 1]! : null;
    const next = idx >= 0 && idx < docs.length - 1 ? docs[idx + 1]! : null;
    const related = docs
      .filter(
        (d) => d.category === activeDoc.category && d.slug !== activeDoc.slug,
      )
      .slice(0, 2);
    return { prevDoc: prev, nextDoc: next, relatedDocs: related };
  }, [activeDoc, docs]);

  const breadcrumbs: DocumentationBreadcrumb[] = useMemo(() => {
    if (!activeDoc) return [];
    const categoryLabel = t(
      `docs:categories.${activeDoc.category}`,
      DOC_CATEGORIES.find((c) => c.id === activeDoc.category)?.label[lang] ||
        activeDoc.category,
    );
    return [{ label: categoryLabel }, { label: activeDoc.title }];
  }, [activeDoc, lang, t]);

  const desktopSidebar = (
    <DocsSidebar
      lang={lang}
      categories={DOC_CATEGORIES}
      docs={docs}
      activeSlug={activeDoc?.slug ?? null}
      returnPath={returnPath}
      appVersion={APP_VERSION}
      collapsed={sidebarCollapsed}
      onToggleCollapse={() => setSidebarCollapsed((prev) => !prev)}
      onOpenSearch={() => setSearchOpen(true)}
      onSelectDoc={(s) => handleSelectDoc(s)}
      onSelectHome={handleSelectHome}
      onReturnToWorkspace={handleReturn}
    />
  );

  const mobileSidebar = (
    <DocsSidebar
      lang={lang}
      categories={DOC_CATEGORIES}
      docs={docs}
      activeSlug={activeDoc?.slug ?? null}
      returnPath={returnPath}
      appVersion={APP_VERSION}
      collapsed={false}
      onCloseMobile={() => setMobileSidebarOpen(false)}
      onOpenSearch={() => {
        setMobileSidebarOpen(false);
        setSearchOpen(true);
      }}
      onSelectDoc={(s) => handleSelectDoc(s)}
      onSelectHome={handleSelectHome}
      onReturnToWorkspace={handleReturn}
    />
  );

  return (
    <DocumentationLayout
      returnPath={returnPath}
      onSelectHome={handleSelectHome}
      onReturnToWorkspace={handleReturn}
      onOpenSearch={() => setSearchOpen(true)}
      sidebarContent={desktopSidebar}
      sidebarCollapsed={sidebarCollapsed}
      onToggleSidebarCollapse={() => setSidebarCollapsed((prev) => !prev)}
      breadcrumbs={breadcrumbs}
      mobileSidebarOpen={mobileSidebarOpen}
      onMobileSidebarOpenChange={setMobileSidebarOpen}
      mobileSidebarContent={mobileSidebar}
    >
      <div className="w-full" data-testid="docs-experience-root">
        {!activeDoc ? (
          <DocsHome
            lang={lang}
            appVersion={APP_VERSION}
            onSelectDoc={(slug) => handleSelectDoc(slug)}
            onOpenSearch={() => setSearchOpen(true)}
            onNavigate={onNavigate}
          />
        ) : docState.loading && !docState.content ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            {t("docs:article.loading")}
          </div>
        ) : (
          <DocsArticleLayout
            lang={lang}
            appVersion={APP_VERSION}
            categories={DOC_CATEGORIES}
            docs={docs}
            activeDoc={activeDoc}
            content={docState.content}
            actualLang={docState.actualLang}
            isFallback={docState.isFallback}
            headings={activeDoc.headings || []}
            activeHash={activeHash}
            prevDoc={prevDoc}
            nextDoc={nextDoc}
            relatedDocs={relatedDocs}
            onSelectDoc={handleSelectDoc}
            onSelectHome={handleSelectHome}
            returnPath={returnPath}
            onReturnToWorkspace={handleReturn}
          />
        )}

        <DocsSearchDialog
          open={searchOpen}
          onOpenChange={setSearchOpen}
          lang={lang}
          onSelectResult={(slug, hash) => {
            setSearchOpen(false);
            handleSelectDoc(slug, hash);
          }}
        />
      </div>
    </DocumentationLayout>
  );
}

export default DocsView;
