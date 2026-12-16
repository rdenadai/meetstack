# IAM/RBAC Security & Architecture Review

<summary>

## 1. Permission Dependency Graphs

- **24 PERMISSION_KEYS** defined in `packages/contracts/src/iam.ts`; **28** in `packages/core/src/iam/rbac-catalog.ts` catalog
- Hierarchical structure: `users.manage → users.read`, `roles.manage → roles.read`, `presentations.update/delete/operate/moderate → presentations.read`
- **System roles** (admin/organizer/host/moderator/viewer) with scoped permissions defined in `SYSTEM_ROLE_SEEDS`
- Permission keys are enum strings consumed consistently across all layers: contracts, repository, service, middleware, and realtime
- `ESSENTIAL_ADMIN_PERMISSIONS` subset must be preserved when modifying the admin role via `setRolePermissions`

## 2. System Role Protection

- `isSystem` checks in `deleteCustomRole` and `setRolePermissions` throw `SYSTEM_ROLE_PROTECTED` error (403)
- `rbac-catalog.ts` defines `SYSTEM_ROLE_SEEDS` (admin/organizer/host/moderator/viewer) and `SYSTEM_ROLE_PRIORITY` ordering
- All custom role operations (`createCustomRole`, `updateCustomRole`, `deleteCustomRole`) check `existing.isSystem` to prevent overwriting system roles
- `rbac-service.ts` `assertActorCanDelegatePermissions()` validates actor has requested permissions before delegating
- Attempting to modify system roles via custom role APIs results in explicit 403 errors

## 3. Optimistic Concurrency + Last-Admin Protection

- **Optimistic concurrency**: Roles have `updatedAt` version field; conflicts detected via version mismatch
- **Last-admin protection**: `LAST_ADMIN_ADVISORY_LOCK_KEY` constant (72819401) used in `PostgresRbacRepository` with `pg_advisory_xact_lock` within `db.transaction`
- `computePrimarySystemRole()` determines user's primary role from assigned system roles
- `auth-routes.ts` `requireAdminActor` and `admin-auth.ts` `requireAdmin()` both check `role === "admin"` (hardcoded checks to be replaced)
- `setRolePermissions` validates admin can't lose `ESSENTIAL_ADMIN_PERMISSIONS`
- `assignUserRole` blocks auto-elevation (self-escalation to admin)
- `removeUserRole`/`setUserRoles` have last-admin protection via advisory lock

## 4. Removing Hardcoded `role !== "admin"` Checks

- **`apps/api/src/auth-routes.ts` line 170**: hardcoded `authCtx.user.role !== "admin"` in `requireAdminActor` — must be removed and replaced with `registerGlobalAuthorizationGuard`
- **`apps/api/src/admin-auth.ts`**: hardcoded `role !== "admin"` check in `requireAdmin()` — must be replaced
- **Replacement**: `registerGlobalAuthorizationGuard()` preHandler hook from `authorization-middleware.ts` centralizes all admin/authorization logic
- The guard enforces:
  1. `mustChangePassword` blocking all non-allowlisted endpoints even with hostToken
  2. Allows PUBLIC routes (auth, catalog, tools, sessions)
  3. Fails 503 if authorization service unavailable
  4. SESSION_SCOPED routes allow hostToken delegation when no IAM session present
  5. Requires authenticated IAM session for protected routes
  6. Enforces workspace scope
  7. CSRF on state-changing requests
  8. Central RBAC authorization via `authorizationService.authorize()`
- This eliminates all scattered `role !== "admin"` checks across auth-routes, admin-auth, and other route handlers

## 5. Cache Invalidation + Realtime Permission Re-evaluation

- **`AuthorizationService`** (`packages/core/src/iam/authorization.ts`): cache (Map) with `onPermissionsChanged()`, `invalidateUser()`, `invalidateAll()`
- **Decision order**:
  1. Account status / session state / mustChangePassword enforcement (even with hostToken)
  2. Session-scoped verified hostToken for allowlisted permissions only (NEVER global admin)
  3. RBAC permissions from `user_roles → role_permissions`
  4. Ownership / workspace scope checks
- **`SESSION_SCOPED_HOST_PERMISSIONS`**: 8 permissions (presentations.read, operate, moderate, quiz.operate, wordcloud.moderate, raffle.manage/operate, racer.operate) that allow hostToken delegation in session scope
- **Resource ownership**: if `resourceOwnerId !== principal.userId` AND user is not admin, return `OWNERSHIP_REQUIRED`
- **Realtime** (`apps/api/src/realtime.ts`):
  - `bindSocketIdentity()` uses `authorizationService.authorize()` per-socket per-permission
  - `onPermissionsChanged()` revokes sockets when user roles/permissions change, account disabled, or sessions revoked
  - Socket.IO middleware re-validates on each packet via `bindSocketIdentity` — realtime re-evaluation on every message
  - `checkSocketFeature()` uses `featureAccess.resolveAccess()` with dynamic user/role/isActiveSession context
- **Edge case**: Cache staleness if `invalidateUser()`/`invalidateAll()` not called after role modifications — all services call it explicitly after modifications

---

## Security Edge Cases to Watch

1. **mustChangePassword bypass**: must be enforced even when hostToken is present; non-allowlisted endpoints must block
2. **Session-scoped token expansion**: `SESSION_SCOPED_HOST_PERMISSIONS` (8 perms) must not be expanded globally; hostToken should never grant global admin scope
3. **Race conditions in role versioning**: optimistic concurrency conflicts if two clients modify same role simultaneously without proper retry logic
4. **Last-admin protection across transactions**: advisory lock must work across Postgres transaction boundaries; orphaned sessions must not retain admin status
5. **Self-escalation via role assignment**: regular users must not be able to assign themselves admin through any API path; `assignUserRole` blocking must be comprehensive
6. **System role accidental overwrite**: `isSystem` checks must cover all custom role modification paths (create/update/delete)
7. **Cache invalidation timing**: `invalidateUser()` called after every repository/service modification must be verified; missed invalidation leads to stale permissions
8. **Resource ownership with admin tokens**: ownership checks must not be bypassed even when admin token is present on public/non-admin routes
9. **CONCURRENT role deletions**: two concurrent deletions of same custom role; 409 ROLE_IN_USE when role has assigned users must be handled consistently
10. **Permission leakage through realtime sockets**: disconnected sockets or orphaned socket.data may still hold stale IAM principal; revocation on permissionsChanged must be comprehensive

</summary>
