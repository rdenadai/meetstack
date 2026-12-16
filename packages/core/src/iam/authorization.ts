import type {
  EffectivePermissions,
  PermissionKey,
  SystemRoleSlug,
  UserStatus,
} from "@meetstack/contracts";
import type { RbacRepository } from "./rbac-repository.js";

export interface AuthPrincipal {
  userId: string;
  role: SystemRoleSlug;
  status: UserStatus;
  sessionId: string;
  sessionActive: boolean;
  mustChangePassword: boolean;
  workspaceId?: string;
}

export interface AuthorizationRequest {
  principal?: AuthPrincipal | null;
  permission?: PermissionKey;
  /**
   * Operations explicitly allowed while mustChangePassword is true:
   * only self-identification, password change, and logout.
   */
  allowDuringPasswordChange?: boolean;
  /**
   * Workspace requested for the operation (defaults to "global").
   */
  workspaceId?: string;
  /**
   * Optional resource owner userId for ownership/BOLA checks.
   */
  resourceOwnerId?: string;
  /**
   * Optional session code for session-scoped operations.
   */
  sessionCode?: string;
  /**
   * True when a cryptographically verified session-scoped hostToken matches
   * the target sessionCode. NEVER grants global administrative permissions.
   */
  verifiedHostTokenForSession?: boolean;
}

export type AuthorizationDenialReason =
  | "UNAUTHENTICATED"
  | "ACCOUNT_INACTIVE"
  | "SESSION_INACTIVE"
  | "PASSWORD_CHANGE_REQUIRED"
  | "PERMISSION_DENIED"
  | "WORKSPACE_FORBIDDEN"
  | "OWNERSHIP_REQUIRED";

export interface AuthorizationDecision {
  allowed: boolean;
  statusCode: 200 | 401 | 403;
  reason?: AuthorizationDenialReason;
  effectivePermissions?: PermissionKey[];
  grantedVia?: "rbac" | "host_token" | "authenticated";
}

const SESSION_SCOPED_HOST_PERMISSIONS = new Set<PermissionKey>([
  "presentations.read",
  "presentations.operate",
  "presentations.moderate",
  "quiz.operate",
  "wordcloud.moderate",
  "raffle.manage",
  "raffle.operate",
  "racer.operate",
]);

export type PermissionsChangedListener = (userId: string) => void;

export class AuthorizationService {
  private readonly cache = new Map<string, EffectivePermissions>();
  private readonly listeners = new Set<PermissionsChangedListener>();

  constructor(private readonly rbacRepo: RbacRepository) {}

  onPermissionsChanged(listener: PermissionsChangedListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  invalidateUser(userId: string): void {
    for (const key of this.cache.keys()) {
      if (key.startsWith(`${userId}:`)) {
        this.cache.delete(key);
      }
    }
    for (const listener of this.listeners) {
      try {
        listener(userId);
      } catch {
        // Best-effort listener notification
      }
    }
  }

  invalidateAll(): void {
    const affectedUsers = new Set<string>();
    for (const key of this.cache.keys()) {
      const uid = key.split(":")[0];
      if (uid) affectedUsers.add(uid);
    }
    this.cache.clear();
    for (const uid of affectedUsers) {
      for (const listener of this.listeners) {
        try {
          listener(uid);
        } catch {
          // Best-effort listener notification
        }
      }
    }
  }

  async getEffectivePermissions(
    userId: string,
    workspaceId = "global",
  ): Promise<EffectivePermissions> {
    const cacheKey = `${userId}:${workspaceId}`;
    const cached = this.cache.get(cacheKey);
    if (cached) return cached;
    const resolved = await this.rbacRepo.getUserEffectivePermissions(
      userId,
      workspaceId,
    );
    this.cache.set(cacheKey, resolved);
    return resolved;
  }

  /**
   * Central deny-by-default authorization evaluator.
   * Evaluates in strict order:
   * 1. If a principal is present, account status, session state, and mustChangePassword
   *    are enforced FIRST — even if a hostToken is also supplied (prevents bypass).
   * 2. Session-scoped verified hostToken is accepted ONLY for explicitly allowlisted
   *    session operational permissions and NEVER for global admin permissions.
   * 3. Authenticated principal permissions from RBAC (user_roles -> role_permissions).
   * 4. Ownership / workspace scope when applicable.
   */
  async authorize(req: AuthorizationRequest): Promise<AuthorizationDecision> {
    const principal = req.principal ?? null;

    if (principal) {
      if (
        req.workspaceId &&
        req.workspaceId !== (principal.workspaceId ?? "global")
      ) {
        return { allowed: false, statusCode: 403, reason: "PERMISSION_DENIED" };
      }
      if (principal.status !== "active") {
        return {
          allowed: false,
          statusCode: 403,
          reason: "ACCOUNT_INACTIVE",
        };
      }
      if (!principal.sessionActive) {
        return {
          allowed: false,
          statusCode: 401,
          reason: "SESSION_INACTIVE",
        };
      }
      if (principal.mustChangePassword && !req.allowDuringPasswordChange) {
        return {
          allowed: false,
          statusCode: 403,
          reason: "PASSWORD_CHANGE_REQUIRED",
        };
      }
    }

    // If no specific permission is requested, just require an active authenticated session
    if (!req.permission) {
      if (!principal) {
        return {
          allowed: false,
          statusCode: 401,
          reason: "UNAUTHENTICATED",
        };
      }
      return {
        allowed: true,
        statusCode: 200,
        grantedVia: "authenticated",
      };
    }

    // Check RBAC permissions for authenticated principal first
    if (principal) {
      const workspaceId = req.workspaceId || principal.workspaceId || "global";
      const effective = await this.getEffectivePermissions(
        principal.userId,
        workspaceId,
      );

      if (effective.permissions.includes(req.permission)) {
        // Ownership check if resourceOwnerId is provided and user does not hold global admin override
        if (
          req.resourceOwnerId &&
          req.resourceOwnerId !== principal.userId &&
          !effective.roles.some((r) => r.slug === "admin")
        ) {
          return {
            allowed: false,
            statusCode: 403,
            reason: "OWNERSHIP_REQUIRED",
            effectivePermissions: effective.permissions,
          };
        }
        return {
          allowed: true,
          statusCode: 200,
          effectivePermissions: effective.permissions,
          grantedVia: "rbac",
        };
      }
    }

    // Session-scoped hostToken fallback (ONLY for session operational permissions,
    // NEVER for global admin permissions, and NEVER if an attached principal was blocked above).
    if (
      req.verifiedHostTokenForSession &&
      req.sessionCode &&
      SESSION_SCOPED_HOST_PERMISSIONS.has(req.permission)
    ) {
      return {
        allowed: true,
        statusCode: 200,
        grantedVia: "host_token",
      };
    }

    if (!principal) {
      return {
        allowed: false,
        statusCode: 401,
        reason: "UNAUTHENTICATED",
      };
    }

    return {
      allowed: false,
      statusCode: 403,
      reason: "PERMISSION_DENIED",
    };
  }
}
