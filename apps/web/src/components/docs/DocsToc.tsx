import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ChevronDown, ChevronRight, List } from "lucide-react";

export interface TocHeading {
  id: string;
  text: string;
  level: number;
}

export interface TocGroup {
  id: string;
  title: string;
  active?: boolean;
  headings: TocHeading[];
  onSelectGroup?: () => void;
}

export function filterArticleHeadings(headings: TocHeading[]): TocHeading[] {
  return headings.filter((heading) => heading.level >= 2 && heading.level <= 3);
}

interface DocsTocProps {
  headings: TocHeading[];
  groups?: TocGroup[];
  activeHash?: string;
  variant?: "mobile" | "desktop";
  contentSelector?: string;
}

export function DocsToc({
  headings,
  groups,
  activeHash,
  variant = "desktop",
  contentSelector = '[data-testid="docs-article-content"]',
}: DocsTocProps) {
  const { t } = useTranslation(["docs"]);
  const articleHeadings = useMemo(
    () => filterArticleHeadings(headings),
    [headings],
  );
  const articleGroups = useMemo(
    () =>
      groups?.map((group) => ({
        ...group,
        headings: filterArticleHeadings(group.headings),
      })),
    [groups],
  );
  const [activeId, setActiveId] = useState<string>(
    activeHash || articleHeadings[0]?.id || "",
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    if (activeHash) {
      setActiveId(activeHash);
    } else if (articleHeadings[0]?.id) {
      setActiveId(articleHeadings[0].id);
    }
  }, [activeHash, articleHeadings]);

  useEffect(() => {
    if (
      articleHeadings.length === 0 ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const container = document.querySelector(contentSelector);
    if (!container) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
            break;
          }
        }
      },
      { rootMargin: "-90px 0px -70% 0px", threshold: 0.1 },
    );

    for (const h of articleHeadings) {
      const el = document.getElementById(h.id);
      if (el && container.contains(el)) observer.observe(el);
    }

    return () => observer.disconnect();
  }, [articleHeadings, contentSelector]);

  useEffect(() => {
    const onHashChange = () => setActiveId(window.location.hash.slice(1));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const scrollToHeading = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        document.documentElement.dataset.motion === "reduced");
    el.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
    setActiveId(id);
    setMobileOpen(false);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.hash = id;
      window.history.replaceState({}, "", url.toString());
    }
  };

  if (
    articleHeadings.length === 0 &&
    (!articleGroups || articleGroups.length === 0)
  ) {
    return null;
  }

  const renderHeadingList = (items: TocHeading[]) => (
    <ul className="space-y-1 text-xs">
      {items.map((h) => {
        const isActive = activeId === h.id;
        return (
          <li key={h.id} className={h.level >= 3 ? "pl-3" : ""}>
            <button
              type="button"
              onClick={() => scrollToHeading(h.id)}
              className={`w-full text-left py-1 px-2 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                isActive
                  ? "border-l-2 border-primary text-primary font-medium bg-primary/5"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
              }`}
            >
              {h.text}
            </button>
          </li>
        );
      })}
    </ul>
  );

  const tocContent = articleGroups ? (
    <div className="space-y-2.5">
      {articleGroups.map((group) => {
        const isCollapsed = collapsedGroups[group.id] ?? !group.active;
        return (
          <div key={group.id} className="space-y-1">
            <button
              type="button"
              aria-expanded={!isCollapsed}
              onClick={() => {
                if (group.onSelectGroup && !group.active) {
                  group.onSelectGroup();
                } else {
                  setCollapsedGroups((prev) => ({
                    ...prev,
                    [group.id]: !isCollapsed,
                  }));
                }
              }}
              className={`w-full flex items-center justify-between gap-1.5 px-2 py-1 rounded-md text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                group.active
                  ? "text-foreground bg-muted/50"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
              }`}
            >
              <span className="truncate">{group.title}</span>
              {isCollapsed ? (
                <ChevronRight className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
            {!isCollapsed && (
              <div className="pl-1.5">{renderHeadingList(group.headings)}</div>
            )}
          </div>
        );
      })}
    </div>
  ) : (
    renderHeadingList(articleHeadings)
  );

  if (variant === "mobile") {
    return (
      <div className="xl:hidden rounded-xl border border-border bg-card/60">
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex items-center gap-2">
            <List className="w-3.5 h-3.5" />
            <span>{t("docs:article.onThisPage")}</span>
          </span>
          <ChevronDown
            className={`w-4 h-4 transition-transform ${
              mobileOpen ? "rotate-180" : ""
            }`}
          />
        </button>
        {mobileOpen && <div className="px-3 pb-3">{tocContent}</div>}
      </div>
    );
  }

  return (
    <aside
      aria-label={t("docs:article.onThisPage")}
      className="hidden xl:block sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto pl-3 border-l border-border/60 space-y-2.5 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border/60"
    >
      <div className="px-2 text-[11px] font-mono uppercase tracking-wider font-semibold text-muted-foreground">
        {t("docs:article.onThisPage")}
      </div>
      {tocContent}
    </aside>
  );
}
