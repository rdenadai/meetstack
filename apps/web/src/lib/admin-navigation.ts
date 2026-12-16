import type { PermissionKey, PublicUser } from "@meetstack/contracts";

const ADMIN_RETURN_PATH_KEY = "meetstack_admin_return_path";

const ADMIN_PERMISSION_KEYS: readonly PermissionKey[] = [
  "users.read",
  "users.manage",
  "roles.read",
  "roles.manage",
  "audit.read",
  "settings.manage",
  "modules.manage",
];

/**
 * Checks whether the authenticated user has any administrative capability
 * (either via explicit RBAC permissions, legacy admin role, or feature_flags access).
 */
export function hasAnyAdminCapability(
  hasPermission: (perm: PermissionKey) => boolean,
  authUser: PublicUser | null,
  isAllowed?: (featureKey: string, fallback?: boolean) => boolean,
): boolean {
  if (!authUser) return false;
  if (authUser.role === "admin") return true;
  if (ADMIN_PERMISSION_KEYS.some((perm) => hasPermission(perm))) return true;
  if (isAllowed && isAllowed("feature_flags", false)) return true;
  return false;
}

/**
 * Sanitizes a return path to prevent open redirects and navigation loops
 * back into /settings or /admin.
 */
export function sanitizeAdminReturnPath(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return "/";
  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") return "/";
    const p = parsed.pathname.toLowerCase();
    if (
      p === "/settings" ||
      p.startsWith("/settings/") ||
      p === "/admin" ||
      p.startsWith("/admin/") ||
      p === "/configuracoes" ||
      p.startsWith("/configuracoes/")
    ) {
      return "/";
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return "/";
  }
}

export function saveAdminReturnPath(path: string): void {
  if (typeof window === "undefined") return;
  const safe = sanitizeAdminReturnPath(path);
  if (safe !== "/") {
    try {
      window.sessionStorage.setItem(ADMIN_RETURN_PATH_KEY, safe);
    } catch {
      // Ignore storage errors
    }
  }
}

export function getAdminReturnPath(): string {
  if (typeof window === "undefined") return "/";
  try {
    return sanitizeAdminReturnPath(
      window.sessionStorage.getItem(ADMIN_RETURN_PATH_KEY),
    );
  } catch {
    return "/";
  }
}
