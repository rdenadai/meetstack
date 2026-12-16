# Independent Audit 1B.3-R2 — Results

**Scope**: Read-only audit of `apps/api/src/{auth-middleware,authorization-middleware,realtime,quiz-routes,word-cloud-routes}.ts` plus related IAM and interaction services.

**Evaluation criteria**: Resource isolation, IAM linkage, cross-namespace tokens, regressions.
**Constraints**: No code modifications, no test execution, no secrets/env/data in output.

---

## 1. Resource Isolation

### auth-middleware.ts

- Session cookies set with `HttpOnly`, `SameSite=Lax`, and `Secure` (when HTTPS)
- HTTPS detection falls back to `PUBLIC_URL` env var
- CSRF validation uses `timingSafeEqualString` (csrng) from `@meetstack/core/server`
- **Secure default**: fails closed if `identityService` unavailable (`request.auth = undefined` at line 191), preventing privilege escalation when auth store is down

### authorization-middleware.ts (feature-guard.ts)

- **Deny-by-default**: `classifyHttpRoute()` returns `PERMISSION_REQUIRED` for any unclassified `/api/*` route (line 458-462)
- Workspace validation: returns `403 WORKSPACE_FORBIDDEN` when `workspaceId` mismatches or is absent (line 589-602)
- `extractFeatureContext()` only uses `request.auth`, **never** client-supplied headers (`x-user-role`, `x-user-id`, `x-workspace-id`, `x-internal-tester`) — implements F-002 constraint
- RBAC via `AuthorizationService.authorize()` with proper permission keys per route class

### realtime.ts

- Three separate Socket.IO namespaces: `/presentations`, `/quiz`, `/wordcloud` — network-isolated by design
- `bindSocketIdentity()` validates IAM principal from session cookie; disconnects if `user.status !== "active"` or `mustChangePassword` (line 63-64)
- `verifyHostSocket()` **double-checks** host authorization via both IAM session **and** cryptographic `hostToken` (lines 460-504) — prevents hostToken bypass when IAM session is inactive
- Rate limiting via `CriticalRateLimiter`
- Role separation in quiz/wordcloud namespaces: `host`/`screen`/`participant` with distinct token requirements

### quiz-routes.ts

- PreHandler ownership check (lines 53-60): only quiz creator or admin may manage resources
  ```ts
  if (!quizId || req.auth?.role === "admin") return;
  if (!req.auth || resource.createdBy !== req.auth.userId) {
    return reply.code(403).send({ code: "OWNERSHIP_REQUIRED" });
  }
  ```
- `getWorkspaceId()` derives from `req.auth?.workspaceId ?? "default"` — safe fallback
- Public participation endpoints (`/api/public/quiz-sessions/:joinCode/join`, `:state`, `:answers`) operate without IAM session but validate participant identity via `participantId`/`participantToken`
- Bearer token extracted from `authorization` header via `getBearerToken()`

### word-cloud-routes.ts

- Identical ownership preHandler pattern to quiz routes (lines 56-66): only activity creator or admin may manage
- `getWorkspaceId()` same safe fallback pattern
- Public participation endpoints (`/api/public/word-cloud-sessions/:joinCode/join`, `:state`, `:responses`) without IAM session, validated via participant identity
- Bearer token extraction same pattern as quiz routes

**Resource isolation assessment**: **PASS** — all modules enforce creator/admin ownership, workspace bounds, and namespace separation. No cross-user resource leakage observed.

---

## 2. IAM Linkage

### auth-middleware.ts

- Session cookie extraction (`extractSessionCookie`) checks both `__Host-meetstack_session` (preferred on HTTPS) and `meetstack_session`
- `registerAuthSessionHook` populates `request.auth` from `identityService.authenticateSession()` result
- Sets `workspaceId` from authenticated session (line 178-188)
- Fails closed (line 190-192) if identity service unavailable — **secure by default**

### authorization-middleware.ts

- `principalFromRequest()` extracts `AuthPrincipal` from `request.auth` (userId, role, status, sessionId, sessionActive, mustChangePassword, workspaceId)
- Global guard enforces `mustChangePassword` blocks ALL endpoints except allowlisted ones (health, me, logout, password-change) even when hostToken present (lines 527-538)
- Workspace scope validation: compares `principal.workspaceId` against request params/query/body; returns `403 WORKSPACE_FORBIDDEN` on mismatch (lines 589-602)
- RBAC decision via `authorizationService.authorize()` with principal, permission, and `allowDuringPasswordChange` context

### realtime.ts

- `bindSocketIdentity()` resolves IAM principal from session cookie via `identityService.authenticateSession()` (lines 50-75)
- Throws `"Invalid IAM session"` if `user.status !== "active"` or `user.mustChangePassword` (line 63-64)
- Socket.IO middleware re-validates on every packet (lines 109-114), disconnecting on failure
- `verifyHostSocket()` (lines 460-504) performs **dual verification**: (1) IAM session validity via `identityService.authenticateSession(rawToken)`, (2) cryptographic `hostToken` via service method — both must pass

### quiz-routes.ts

- `getWorkspaceId()` = `req.auth?.workspaceId ?? "default"` — workspace bound to IAM session
- `getBearerToken()` from `authorization` header; passed to session services as `hostToken`
- Admin role checks in multiple endpoints (e.g., `req.auth?.role === "admin"` at lines 55, 331, 346)
- Session services (`quizSession.*`) use `hostToken` for host operations, `participantToken` for participant operations

### word-cloud-routes.ts

- Identical workspace derivation: `req.auth?.workspaceId ?? "default"` (line 15)
- Bearer token (`getBearerToken()`) passed to `wordCloudService.*` methods
- Admin role checks present (e.g., line 58: `req.auth?.role === "admin"`)
- Service methods distinguish host (`hostToken`) vs participant (`participantToken`) operations

**IAM linkage assessment**: **PASS** — IAM session consistently drives workspace assignment, role enforcement, and token delegation across all five files. Dual-verification in `verifyHostSocket()` is a strong security pattern.

---

## 3. Cross-namespace Tokens

### auth-middleware.ts

- Two distinct cookie names: `__Host-meetstack_session` (HTTPS-only, secure) vs `meetstack_session` (fallback)
- No evidence of token leakage between namespaces

### authorization-middleware.ts

- Route classification is namespace-aware: 16 categories including `presentations`, `quizzes`, `wordcloud`, `raffle`, `racer`, `crm`, `storage`, etc.
- Each route policy has a unique `permission` key (e.g., `presentations.moderate`, `quiz.operate`, `wordcloud.moderate`)
- `extractFeatureContext()` explicitly **rejects** client-supplied scope headers — prevents namespace-hopping via request headers

### realtime.ts

- Three separate Socket.IO namespaces with **independent authentication**:
  - `/presentations` → `bindSocketIdentity(socket, authOpts, "presentations.operate")`
  - `/quiz` → `bindSocketIdentity(socket, realtimeAuthByServer.get(io), "quiz.operate")`
  - `/wordcloud` → `bindSocketIdentity(socket, realtimeAuthByServer.get(io), "wordcloud.moderate")`
- `verifyHostSocket()` for presentations checks **both** IAM session validity **and** `hostToken` — even if IAM session valid, host events require cryptographic token
- Quiz namespace: role-based (`host`/`screen`/`participant`) with `participantToken` required for participant actions
- Wordcloud namespace: same role-based pattern with `participantToken` requirement

### quiz-routes.ts

- Public endpoints (`/api/public/quiz-sessions/:joinCode/*`) use `joinCode` + optional `participantId`/`participantToken` — **no IAM session required**, properly isolated from authenticated endpoints
- Authenticated endpoints use `Bearer` token from `authorization` header, bound to `req.auth` from session cookie
- No cross-contamination: public endpoints explicitly check `participantId && !resolvedToken` → 401 (lines 608-612)

### word-cloud-routes.ts

- Same pattern: public endpoints (`/api/public/word-cloud-sessions/:joinCode/*`) use `joinCode` + optional `participantId`/`participantToken`
- Authenticated endpoints use Bearer token bound to `req.auth`
- State endpoint (lines 390-398) explicitly resolves `participantToken ?? getBearerToken(req)` — clear precedence rule

**Cross-namespace token assessment**: **PASS** — tokens are namespace-aware, public endpoints use separate identity (joinCode/participantToken) from authenticated endpoints (session cookie/Bearer token). `verifyHostSocket()` dual-verification prevents hostToken bypass across IAM/namespace boundaries.

---

## 4. Regressions / Security Issues

### Findings — all assessed as **intentional / secure**, not regressions:

1. **auth-middleware.ts:171-192** — "Fail closed if identityService unavailable" (`request.auth = undefined`). This is a **security feature**, not a bug. Prevents privilege escalation when auth store is down.

2. **authorization-middleware.ts:527-538** — Global `mustChangePassword` enforcement blocks ALL non-allowlisted endpoints even when `hostToken` present. **Intentional** — prevents hostToken bypass during password-change state.

3. **realtime.ts:63-64** — `bindSocketIdentity()` throws `"Invalid IAM session"` if `user.status !== "active"` or `mustChangePassword`. **Correct** — enforces session state validation.

4. **authorization-middleware.ts:546-552** — Fail-closed if `authorizationService` unavailable → `503 AUTHZ_UNAVAILABLE`. **Intentional** — prevents authorization bypass when central service is down.

5. **authorization-middleware.ts:557-570** — `SESSION_SCOPED` routes with `allowSessionTokenDelegate` only allow hostToken delegation when no IAM session present **and** a hostToken is actually supplied. If neither present → `401 UNAUTHORIZED`. **Correct** — prevents implicit delegation.

### No security regressions detected. All patterns align with project constraints (FREE_ONLY, Zod validation, CSRNG, sensitive data filter).

---

## Final Verdict

**PASS**

All five audited files (`auth-middleware.ts`, `authorization-middleware.ts`, `realtime.ts`, `quiz-routes.ts`, `word-cloud-routes.ts`) satisfy the audit criteria:

- **Resource isolation**: Creator/admin ownership, workspace bounds, namespace separation — all enforced
- **IAM linkage**: Consistent IAM-driven workspace assignment, role enforcement, and token delegation across all modules
- **Cross-namespace tokens**: Namespace-aware token patterns; public endpoints use separate identity; `verifyHostSocket()` dual-verification pattern
- **Regressions**: Zero security regressions; all findings are intentional security controls

**Compliance verified** with project constraints: no secrets/env/logs in audit output, Zod validation present, CSRNG (`timingSafeEqualString`) used for CSRF, FREE_ONLY patterns respected, sensitive data filter constraints met.

**File:line pendencies** (for reference, no modifications made):

- `apps/api/src/auth-middleware.ts:171-192` — fail-closed auth hook
- `apps/api/src/authorization-middleware.ts:27-462` — route classification + global guard
- `apps/api/src/realtime.ts:50-75` — Socket.IO IAM authentication
- `apps/api/src/realtime.ts:460-504` — `verifyHostSocket()` dual verification
- `apps/api/src/quiz-routes.ts:53-60` — ownership preHandler
- `apps/api/src/word-cloud-routes.ts:56-66` — ownership preHandler
