import type { DocEntry } from "../docs/registry.js";
import { resolveDocSlug } from "../docs/registry.js";

export const DOCS_RETURN_PATH_KEY = "meetstack_docs_return_path";
const sensitive = new Set([
  "token",
  "access_token",
  "hostToken",
  "password",
  "secret",
  "csrf",
  "code",
]);

export function sanitizeReturnPath(raw: string | null | undefined): string {
  if (
    !raw ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.startsWith("/\\")
  )
    return "/";
  try {
    const url = new URL(
      raw,
      typeof window !== "undefined"
        ? window.location.origin
        : "http://localhost",
    );
    if (
      url.origin !==
        (typeof window !== "undefined"
          ? window.location.origin
          : "http://localhost") ||
      url.pathname.startsWith("/docs")
    )
      return "/";
    if (
      !/^\/$|^\/(tools(?:\/[^/]*)*|settings|configuracoes|workspace|overview|crm)(?:\/[^/]*)?$/.test(
        url.pathname,
      )
    )
      return "/";
    for (const key of [...url.searchParams.keys()])
      if (sensitive.has(key)) url.searchParams.delete(key);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}
export function saveWorkspaceReturnPath(path: string) {
  try {
    sessionStorage.setItem(DOCS_RETURN_PATH_KEY, sanitizeReturnPath(path));
  } catch {
    /* unavailable */
  }
}
export function getWorkspaceReturnPath() {
  try {
    return sanitizeReturnPath(sessionStorage.getItem(DOCS_RETURN_PATH_KEY));
  } catch {
    return "/";
  }
}
export function slugifyHeading(text: string) {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[`*_]/g, "")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}
export function createHeadingSlugger() {
  const counts = new Map<string, number>();
  return (text: string) => {
    const base = slugifyHeading(text) || "section";
    const count = (counts.get(base) || 0) + 1;
    counts.set(base, count);
    return count === 1 ? base : `${base}-${count}`;
  };
}
export function buildDocPath(category: string, slug: string, hash = "") {
  return `/docs/${category}/${slug}${hash ? `#${hash}` : ""}`;
}
export function parseDocsLocation(
  pathname: string,
  search: string,
  hash: string,
  docs: DocEntry[],
) {
  const bySlug = (slug: string) =>
    docs.find((doc) => doc.slug === resolveDocSlug(slug));
  const querySlug = new URLSearchParams(search).get("doc");
  if (pathname === "/docs" && querySlug) {
    const doc = bySlug(querySlug);
    return doc
      ? {
          slug: doc.slug,
          category: doc.category,
          hash: hash.replace(/^#/, ""),
          canonicalPath: buildDocPath(
            doc.category,
            doc.slug,
            hash.replace(/^#/, ""),
          ),
          needsRedirect: true,
        }
      : {
          slug: null,
          category: null,
          hash: "",
          canonicalPath: "/docs",
          needsRedirect: true,
        };
  }
  const parts = pathname
    .replace(/^\/docs\/?/, "")
    .split("/")
    .filter(Boolean);
  if (!parts.length)
    return {
      slug: null,
      category: null,
      hash: hash.replace(/^#/, ""),
      canonicalPath: "/docs",
      needsRedirect: false,
    };
  const category = parts[0];
  const doc = parts[1]
    ? bySlug(parts[1])
    : docs.find((item) => item.category === category);
  if (!doc)
    return {
      slug: null,
      category: null,
      hash: "",
      canonicalPath: "/docs",
      needsRedirect: true,
    };
  const cleanHash = hash.replace(/^#/, "");
  return {
    slug: doc.slug,
    category: doc.category,
    hash: cleanHash,
    canonicalPath: buildDocPath(doc.category, doc.slug, cleanHash),
    needsRedirect: pathname !== `/docs/${doc.category}/${doc.slug}`,
  };
}
