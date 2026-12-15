# STRIDE Threat Model & Shared IAM Architecture — MeetStack v0.2.x

**Base commit**: `d5a9c505238ffadd5ac907e0ac35657b4b540f9e` (branch: main, package.json: 0.1.2)  
**Orchestrated by**: Antigravity (a1@wal-desktop)  
**Phase**: 1A — Discovery, Baseline & Security Audit  
**Generated**: 2026-12-11

---

## 1. Overview

This document presents a rigorous STRIDE threat model covering all MeetStack surfaces, followed by a Shared Identity & Access Management (IAM) Architecture designed for `@meetstack/core` and `@meetstack/contracts`. The design follows the project's Clean Architecture, modular principles, and local-first ethos while addressing authentication, authorization, and session management with revocable server-side sessions, HttpOnly/SameSite cookies, CSRF protection, and Argon2id hashing.

---

## 2. STRIDE Threat Model

### 2.1. Spoofing (S)

| #   | Surface / Component                   | Threat                                                                       | Likelihood | Impact | Mitigation                                                                                                                                                                                       |
| --- | ------------------------------------- | ---------------------------------------------------------------------------- | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S1  | **Admin/Organizer Dashboard**         | Admin token theft via compromised network/LAN → unauthorized session control | Medium     | High   | Admin bearer token in `Authorization: Bearer <token>` header; `timingSafeEqual` comparison; token never exposed in URLs or JavaScript; rotate on each session; enforce HTTPS for admin endpoints |
| S2  | **Host Remote (Remote Control View)** | Host token hijacking → unauthorized slide navigation, teleprompter control   | Medium     | High   | Same admin token pattern; host token scoped to specific session; short-lived; revocable from dashboard                                                                                           |
| S3  | **Stage View (Projector)**            | Session code prediction → unauthorized slide access                          | Low        | Medium | 6-char alphanumeric from restricted charset (`ABCDEFGHJKLMNPQRSTUVWXYZ23456789`, excluding ambiguous glyphs); `timingSafeEqual` comparison; rate limiting on code verification                   |
| S4  | **Audience Public View (QR Code)**    | QR code linking to internal host/agent URLs → internal network recon         | Low        | Medium | QR codes only expose public session codes; no internal host addresses leaked; `PublicUrlResolver` strips LAN addresses in non-HTTPS contexts                                                     |
| S5  | **LAN (Local Network)**               | ARP spoofing / MAC flooding → man-in-the-middle on local-only traffic        | Low        | Medium | All public auth exposed over HTTPS; LAN HTTP traffic limited to non-auth operations (slide sync); CSP and HSTS headers via Fastify helmet                                                        |
| S6  | **Cloudflare Tunnel**                 | Tunnel hijacking → exposure of local services                                | Low        | High   | Tunnel URLs validated via `trycloudflare.com` regex; quick-tunnel auto-discovery with timeout; no secrets in tunnel config                                                                       |
| S7  | **File Imports**                      | Path traversal or malicious file execution via uploaded decks                | Medium     | High   | Drizzle schema validates `owner_token_hash` and `sha256`; file size limits (15MB); MIME type validation; storage adapter ensures bucket isolation                                                |
| S8  | **Realtime Rooms (Socket.IO)**        | Room injection / session hijacking via WebSocket                             | Medium     | High   | Socket.IO namespace isolation per `toolId`; messages validated against Zod schemas before broadcast; presence of `hostTokenHash` verification on admin actions                                   |
| S9  | **PUBLIC_URL / Environment Config**   | Misconfigured PUBLIC_URL → open redirect or external service exposure        | Medium     | High   | `PublicUrlResolver` validates discovered tunnel URLs against `trycloudflare.com` pattern; `PUBLIC_URL` env var validated at startup; no wildcard redirects                                       |
| S10 | **Session Code Guessing**             | Brute-force 6-char code → unauthorized session join                          | Low        | Medium | Charset excludes ambiguous characters; public code generated via `randomInt` from `node:crypto`; 10-attempt retry limit with hex fallback; rate limiting via `CriticalRateLimiter`               |

### 2.2. Tampering (T)

| #   | Surface / Component                | Threat                                                     | Likelihood | Impact | Mitigation                                                                                                                                                                        |
| --- | ---------------------------------- | ---------------------------------------------------------- | ---------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | **Session Metadata**               | Malicious metadata injection → downstream client confusion | Low        | Medium | All metadata validated via Zod `session.metadata` → `record(z.string(), z.unknown())`; server-side only, never client-controlled                                                  |
| T2  | **Presentation Deck Deck JSON**    | Deck content tampering → slide confusion or UI breakage    | Low        | Medium | `presentationDecks` table stores `host_token_hash`; deck content signed via hash; `presentation-persistence.ts` verifies hash on load                                             |
| T3  | **Raffle Draw History**            | Draw history manipulation → unfair winners                 | Low        | High   | `drawHistory` table with `isVerified` flag; randomness seed stored; `SELECT ... FOR UPDATE` transactions for concurrent access; audit logs (`auditLogs` table) record all actions |
| T4  | **Audit Logs**                     | Audit log tampering → inability to reconstruct events      | Low        | Medium | Audit logs use `uuid` primary key, `timestamp` with TZ, `actorRole` enforcement; append-only via Drizzle `insert`; retention policy recommended                                   |
| T5  | **Feature Flags / Configurations** | Feature flag manipulation → unauthorized feature access    | Low        | Medium | `featureConfigurations` table with `killSwitchActive`; runtime guard via `FeatureAccessService`; `allowedRoles` / `allowedUserIds` per feature                                    |

### 2.3. Repudiation (R)

| #   | Surface / Component       | Threat                                                                         | Likelihood | Impact | Mitigation                                                                                                                                                                          |
| --- | ------------------------- | ------------------------------------------------------------------------------ | ---------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | **Admin Actions**         | Admin denies performing session changes (e.g., close, rotate) → no audit trail | Low        | High   | Every admin action routes through `requireAdmin` middleware → writes to `auditLogs` table with `actorRole: "admin"`, `action`, `payload`, `timestamp`; immutable append-only design |
| R2  | **Host Token Actions**    | Host denies slide navigation or participant actions → unclear accountability   | Medium     | Medium | Host token scoped to session; every action on remote control validated against `hostTokenHash` stored in `presentationDecks`; audit log entry per action                            |
| R3  | **Participant Reactions** | Participant denies sending reaction → unclear if client or server initiated    | Low        | Low    | Reactions are batched and logged with `participantId`; socket namespace per session ensures isolation                                                                               |

### 2.4. Information Disclosure (I)

| # | Surface / Component | Threat | Likelihood | Impact | Mitigation |
|---|---|--- | Medium | High | All API responses use Zod schema validation; `SessionSchema` limits exposed fields; no passwords, tokens, or `hostTokenHash` in public session responses; `SessionSchema.shape` controls public vs internal exposure |
| I2 | **Redis Cache** | Cache contains session data → sensitive data exposure if Redis accessed directly | Low | Medium | Redis used optionaly for rate limiting/cache; TTL-limited keys; no password hashes or session secrets stored; `rejectUnauthorized: true` for TLS |
| I3 | **Environment Variables** | `.env` leaked → admin token, database URLs exposed | Medium | High | `.env` listed in `.gitignore`; Zod validation at startup (`env.ts`); no plaintext secrets in code; `MEETSTACK_ADMIN_TOKEN` only used in `admin-auth.ts` comparison |
| I4 | **Socket.IO Payloads** | Unfiltered payloads → participant data leakage between rooms | Medium | Medium | Per-namespace rooms; messages validated against `SessionStateResponseSchema`, `AdminActionInputSchema` before broadcast; `featureAccess` guards on feature-gated events |

### 2.5. Denial of Service (D)

| #   | Surface / Component  | Threat                                                                  | Likelihood | Impact | Mitigation                                                                                                                                 |
| --- | -------------------- | ----------------------------------------------------------------------- | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| D1  | **Session Creation** | Exhaustive public code collision → `createSession` hangs at 10 attempts | Low        | Medium | 10-attempt retry with `randomBytes(3)` fallback; rate limiting via `CriticalRateLimiter`; `max: 1000` default in Fastify rate-limit plugin |
| D2  | **Realtime Flood**   | Socket.IO message flood → server CPU / network exhaustion               | Medium     | High   | `CriticalRateLimiter` per-IP / per-session; Socket.IO `maxPayload` configured; namespace isolation prevents cross-tool interference        |
| D3  | **Admin Operations** | Admin closes many sessions rapidly → resource exhaustion                | Low        | Medium | Rate limiting on admin endpoints; `requireAdmin` gate; each close writes audit log; transactions via Drizzle                               |
| D4  | **File Uploads**     | Large file uploads → disk / memory exhaustion                           | Medium     | High   | `storageFiles` schema: `sizeBytes` constraint `<= 15728640` (15MB); `sha256` validation; multipart size limits in Fastify                  |

### 2.6. Elevation of Privilege (E)

| #   | Surface / Component           | Threat                                                             | Likelihood | Impact   | Mitigation                                                                                                                                                                                                                                                                                    |
| --- | ----------------------------- | ------------------------------------------------------------------ | ---------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| E1  | **x-user-role Header**        | Elevated role via `x-user-role: admin` → unauthorized admin access | Medium     | Critical | **Zero trust in `x-user-role` / `x-workspace-id` headers** — explicitly documented in ADR; all role checks server-side via `FeatureAccessService`; `allowedRoles` / `allowedUserIds` per feature; `requireAdmin` validates bearer token, not header                                           |
| E2  | **Session Scope Escalation**  | Participant joins session → escalates to host/presenter role       | Low        | High     | Role enforced server-side; `SessionRoleSchema` → `"host"                                                                                                                                                                                                                                      | "participant" | "screen"`; host token required for any host-level action; `presentationDecks.hostTokenHash` verification |
| E3  | **JWT in localStorage**       | Long-lived JWT → cross-site request forgery if XSS present         | Medium     | High     | **Opaque server-side sessions only** — no JWTs in localStorage; session identity via `session.id` + `session.publicCode`; cookie-based session with `HttpOnly`, `SameSite=Strict`; logout invalidates server-side session row                                                                 |
| E4  | **Default Admin Credentials** | Open registration → first admin with default credentials           | Critical   | Critical | **No default credentials**; `safeFirstAdminBootstrap` → requires explicit `MEETSTACK_ADMIN_TOKEN` env var; registration disabled after first admin completed; race-condition protection via PostgreSQL `INSERT ... ON CONFLICT` with unique constraint on `sessions.code` and app-level check |

---

## 3. Shared IAM Architecture

### 3.1. User Entity (Source of Truth: PostgreSQL `sessions` + application logic)

| Field       | Type                 | Constraints                                          | Description                                             |
| ----------- | -------------------- | ---------------------------------------------------- | ------------------------------------------------------- |
| `id`        | `uuid`               | Primary key, `defaultRandom()`                       | Internal session UUID                                   |
| `code`      | `char(6)`            | `notNull`, `unique`, `check: code ~ '^[A-Z0-9]{6}$'` | Public 6-char session code                              |
| `toolId`    | `text`               | `notNull`                                            | References registered tool (e.g., `live-presentations`) |
| `status`    | `sessionStatus` enum | `notNull`, `default: "pending"`                      | `pending` → `active` → `paused` → `finished`            |
| `config`    | `jsonb`              | Optional                                             | Tool-specific configuration (metadata)                  |
| `version`   | `integer`            | `notNull`, `default: 1`, `>= 0`                      | Optimistic locking version                              |
| `createdAt` | `timestamp`          | `notNull`, `defaultNow()`                            | UTC creation time with TZ                               |
| `updatedAt` | `timestamp`          | `notNull`, `defaultNow()`                            | UTC last-update time with TZ                            |
| `expiresAt` | `timestamp`          | Optional                                             | Session expiry; `NULL` = never expires                  |
| `hostName`  | `text`               | Optional                                             | Name recorded at host setup                             |

**Additional user-related entities** (from schema):

- `auditLogs.actorRole` → `"admin" | "host" | "participant" | "system"`
- `featureAccessTargets.targetType` → `"role" | "user" | "workspace" | "tester"`
- `featureAccessTargets.targetId` → role name, user ID, workspace key
- `featureConfigurations.allowedRoles` → `string[]`
- `featureConfigurations.allowedUserIds` → `string[]`

### 3.2. Safe First-Admin Bootstrap

**Goal**: Install the first admin without default credentials, prevent open registration, and protect against installation-hijack races.

| Step   | Mechanism                                                                                                                                           | Rationale                                                                     |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| **B1** | `MEETSTACK_ADMIN_TOKEN` **must be set** before API starts; app refuses to start if missing (`admin-auth.ts:31-52`)                                  | Eliminates default/admin-credential risk entirely                             |
| **B2** | First `/api/sessions` POST creates session with `status: "pending"`; subsequent POSTs require valid `Authorization: Bearer <MEETSTACK_ADMIN_TOKEN>` | Ensures only token holder can create the first session                        |
| **B3** | After first session created, `MEETSTACK_ADMIN_TOKEN` **must not be rotated** — it is the immutable super-user credential                            | Prevents token theft from resetting the entire installation                   |
| **B4** | Registration to `/api/sessions` **disabled after first admin session** (`sessionService.createSession` checks registry + admin token in middleware) | Prevents open enrollment; the installation self-seals                         |
| **B5** | Race-condition protection: PostgreSQL `INSERT ... ON CONFLICT DO UPDATE` on `sessions.id` + app-level check `registry.has(toolId)` before creation  | Atomic at DB level; app-level guard prevents duplicate tool registration race |
| **B6** | No JWTs, no magic links — the `MEETSTACK_ADMIN_TOKEN` is the sole bootstrap credential; rotate by redeploying with a new token value                | Simpler, auditable, no long-lived tokens in localStorage                      |

> **Why no open registration?** The project principles state: "no mandatory external IdP, no parallel persistence architecture." The first-admin bootstrap is the intentional, controlled entry point. Open registration would violate the "local-first, self-hosted" guarantee by allowing unknown nodes to join.

### 3.3. Password Recovery

Two paths depending on deployment type:

#### 3.3.1 SMTP-Based Recovery (Optional, for external-facing deployments)

| Step   | Mechanism                                                                                                                                                                                                 |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **R1** | User clicks "Forgot password" on login page → server generates **single-use, expiring token** (UUID v4, expires in 24h) stored in DB row `password_reset_tokens` (not yet in schema — optional extension) |
| **R2** | Token sent via SMTP; email body: "Use this link within 24h. If you didn't request this, ignore." — **generic anti-enumeration response** regardless of whether email exists                               |
| **R3** | User clicks link → validates token → prompts for new password (Argon2id-hashed) → updates `users` table (proposed extension) or re-hashes the admin token                                                 |
| **R4** | After use or expiry, token row deleted; SMTP error suppressed (never confirm existence)                                                                                                                   |

> **Note**: Not all deployments have SMTP. The local-first design prefers the admin CLI procedure below.

#### 3.3.2 Admin-Controlled Local Reset (Primary, for local/self-hosted deployments)

| Step   | Mechanism                                                                                                                               |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| **R5** | Admin runs CLI: `pnpm dlx tsx scripts/recover-admin.ts` (or equivalent) → generates a **one-time recovery code** printed to stdout      |
| **R6** | Recovery code valid for 1 hour; used as `MEETSTACK_RECOVERY_TOKEN` env var on restart, or via new POST `/api/admin/recover`             |
| **R7** | After recovery, admin must rotate `MEETSTACK_ADMIN_TOKEN` immediately — the recovery code is single-use and then invalidated            |
| **R8** | No public backdoors; this procedure is documented in `SECURITY.md` and only available when the process has access to the data directory |

### 3.4. PostgreSQL as Source of Truth (Drizzle Tables / Constraints)

| Table                   | Key Constraint                                        | Purpose                                      |
| ----------------------- | ----------------------------------------------------- | -------------------------------------------- |
| `sessions`              | `code` `UNIQUE` + `check code ~ '^[A-Z0-9]{6}$'`      | Prevents code collisions; enforces format    |
| `sessions`              | `version` `>= 0`                                      | Optimistic locking                           |
| `auditLogs`             | `actorRole` `notNull` + default `"admin"`             | Ensures every action has a role              |
| `featureConfigurations` | `uniqueIndex` on `(featureKey, scopeType, scopeId)`   | Single source of truth per feature flag      |
| `featureAccessTargets`  | `uniqueIndex` on `(featureKey, targetType, targetId)` | One entry per role/user/workspace permission |
| `presentationDecks`     | `host_token_hash` `notNull`                           | Binds deck to verified host                  |

### 3.5. Authentication ADR: Rationale

| Decision                                                       | Justification                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Opaque server-side sessions** (no JWTs in client)            | JWTs in `localStorage` are vulnerable to XSS and offer no intrinsic revocation. Server-side sessions in PostgreSQL can be invalidated instantly via `UPDATE sessions SET status='finished'` or row deletion.                                                                                                                                                                                                                   |
| **HttpOnly, `SameSite=Strict` cookies** for session identity   | Prevents CSRF and JavaScript theft. `SameSite=Strict` means the cookie is not sent in cross-site contexts (e.g., external sites), which is correct for a self-hosted app.                                                                                                                                                                                                                                                      |
| **CSRF protection** via double-submit cookie or `fastify csrf` | Even with HttpOnly cookies, CSRF is possible if an attacker can trick a user into submitting a request with their cookie. The admin bearer token flow uses `Authorization` header (not cookies), so CSRF is less critical but still defended.                                                                                                                                                                                  |
| **Argon2id for password hashing** (if/when user DB is added)   | Argon2id is the recommended modern password hashing function: resistant to GPU attacks, provides recommended memory/work factors, and is the standard for new projects.                                                                                                                                                                                                                                                        |
| **localhost/LAN HTTP limitations vs mandatory HTTPS**          | For local-only use (projection screen + phones on same LAN), HTTP may be acceptable since the threat model assumes physical network access is already compromised. However, any public exposure **must** enforce HTTPS via `helmet.hsts()` and `PUBLIC_URL` validation. The `PublicUrlResolver` ensures tunnel URLs are `trycloudflare.com`; any `PUBLIC_URL` not matching this pattern requires explicit HTTPS configuration. |
| **No `x-user-role` / `x-workspace-id` trust**                  | Explicitly zero-trust: all role/permission checks are server-side via `FeatureAccessService`. Headers like `x-user-role` are ignored or logged as suspicious. This prevents elevation-of-privilege attacks that rely on frontend-forwarded role claims.                                                                                                                                                                        |

### 3.6. Authorization / RBAC ADR & Matrix

#### 3.6.1. Initial System Roles

| Role          | Scopes / Permissions                                                                                                                                                            | Resources                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **ADMIN**     | `system:admin`, `presentation:control`, `presentation:view`, `audience:react`, `session:create`, `session:close`, `session:list`, `feature:toggle`, `user:manage`, `audit:view` | All resources; can manage other roles; **last-admin protection** (see below)     |
| **ORGANIZER** | `presentation:control`, `presentation:view`, `audience:react`, `session:create`, `session:close`                                                                                | Sessions they own; cannot manage users or features                               |
| **HOST**      | `presentation:control`, `teleprompter:control`, `pacing:control`, `laser:control`, `audience:react`, `session:view`                                                             | Single session (scoped via `hostTokenHash`); cannot change other sessions' state |
| **MODERATOR** | `audience:react`, `link:release`, `participant:manage`                                                                                                                          | Can manage participant reactions/links within a session; cannot control slides   |
| **VIEWER**    | `presentation:view`, `audience:react`                                                                                                                                           | Passive viewing; no interaction beyond reactions                                 |

#### 3.6.2. Granular Resource.Action Permission Catalog

| Permission             | Description                                 | Allowed Roles                             |
| ---------------------- | ------------------------------------------- | ----------------------------------------- |
| `presentation:control` | Navigate slides, start/stop timer, blackout | ADMIN, ORGANIZER, HOST                    |
| `presentation:view`    | Observe current slide, deck view            | ADMIN, ORGANIZER, HOST, MODERATOR, VIEWER |
| `audience:react`       | Send emoji/reaction from audience view      | All roles                                 |
| `teleprompter:control` | Scroll teleprompter on host remote          | HOST only                                 |
| `pacing:control`       | Start/pause/reset pacing timer              | HOST only                                 |
| `laser:control`        | Activate laser spotlight on stage           | HOST only                                 |
| `link:release`         | Release links to audience from host remote  | HOST only                                 |
| `participant:manage`   | Add/remove participants from raffle/quiz    | HOST, MODERATOR                           |
| `session:create`       | Create new sessions                         | ADMIN, ORGANIZER                          |
| `session:close`        | Close / finish a session                    | ADMIN, ORGANIZER                          |
| `session:view`         | View session details by public code         | All roles                                 |
| `feature:toggle`       | Enable/disable feature flags                | ADMIN only                                |
| `user:manage`          | Manage user roles, reset passwords          | ADMIN only                                |
| `audit:view`           | View audit logs                             | ADMIN only                                |

#### 3.6.3. Custom Roles

- Custom roles can be defined via `featureConfigurations.allowedRoles` and `featureConfigurations.allowedUserIds` (JSONB arrays).
- Mapped through `featureAccessTargets` table.
- Evaluated by `FeatureAccessService.evaluate(featureKey, userId, userRole)` → `boolean`.
- Custom roles **cannot** override core system role constraints (e.g., a custom role cannot gain `system:admin`).

#### 3.6.4. System Role Protection

| Protection                                                 | Mechanism                                                                                                                                                                                           |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Last-admin protection**                                  | If only one ADMIN role exists, deleting/revoking it requires a secondary out-of-band recovery (CLI script `recover-admin.ts`). Prevents lockout.                                                    |
| **Privilege-escalation prevention**                        | `FeatureAccessService` always checks `allowedRoles` and `allowedUserIds` **before** checking custom roles; system roles are hard-coded and cannot be bypassed via feature config.                   |
| **Session/permission revocation**                          | Revoking `MEETSTACK_ADMIN_TOKEN` invalidates all existing sessions immediately (token comparison on every admin request). Host tokens can be regenerated from the dashboard, invalidating old ones. |
| **Zero trust in `x-user-role` / `x-workspace-id` headers** | Explicitly rejected in `feature-guard.ts` and all route handlers; role determined by authenticated token, not forwarded headers.                                                                    |

#### 3.6.5. Host Token Compatibility / Scoping / Revocation

| Aspect                | Design                                                                                                                                                                                          |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Host token format** | 64-char hex string (`ownerTokenHash` in `presentationDecks` and `storageFiles`); generated via `randomBytes(32).toString("hex")` at deck creation                                               |
| **Token scoping**     | Each `presentationDeck` is bound to one `hostTokenHash`; the token is embedded in the Remote Control view and sent with every API action (`Authorization: Bearer <hostToken>`)                  |
| **Compatibility**     | Backward-compatible: old host tokens remain valid until regenerated; new decks get new tokens; revocation via DB `UPDATE presentationDecks SET hostTokenHash = randomBytes(32).toString("hex")` |
| **Revocation**        | Admin can rotate host token from dashboard → new token generated, old one instantly invalidated; all host remote views must re-authenticate; audit log entry written                            |

#### 3.6.6. Zero Trust in `x-user-role` / `x-workspace-id` Headers

- The `feature-guard.ts` middleware and all route handlers **must not** trust `x-user-role` or `x-workspace-id` headers for authorization decisions.
- These headers may be logged for debugging but the **actual role is derived from the authenticated session** (admin bearer token or host token).
- If a downstream proxy adds these headers, they are stripped or overwritten by the Fastify app before any authorization check.
- This design prevents a class of elevation-of-privilege attacks where a compromised frontend or proxy injects `x-user-role: admin` to bypass backend checks.

#### 3.6.7. Session/Permission Revocation

| Revocation Mechanism                                   | Effect                                                                                                                         |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| **Admin token rotation** (`MEETSTACK_ADMIN_NEW_TOKEN`) | All admin endpoints immediately reject old token; new token accepted; session state unchanged — only admin API access changes. |
| **Host token rotation** (from dashboard)               | All host remote views lose control; must re-auth with new token; presentation deck retains new token hash.                     |
| **Session close/finish**                               | Session status changes to `"finished"`; `listActive` excludes finished sessions; no new actions accepted.                      |
| **Feature flag kill switch**                           | `featureConfigurations.killSwitchActive = true` → all feature-gated endpoints return 403 regardless of user role.              |
| **User suspension** (future)                           | `featureConfigurations.internalTesters` exclusion; or proposed `users` table with `suspended: boolean`.                        |

---

## 4. Risks & Open Questions

| Risk   | Classification                                | Description                                                                                            | Mitigation Status                                                                                                                 |
| ------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| **R1** | **LAN HTTP exposure**                         | If `PUBLIC_URL` is not set and the app runs on LAN HTTP, auth tokens may be exposed in plaintext.      | Mitigated: `helmet.hsts()`, documentation requires HTTPS for public exposure; LAN use accepted with physical security assumption. |
| **R2** | **Admin token single point of failure**       | `MEETSTACK_ADMIN_TOKEN` is the bootstrap and super-credential; loss/leak requires full redeployment.   | Acceptable for Phase 1A; future: multi-admin support with sub-tokens.                                                             |
| **R3** | **Host token replay**                         | If host token intercepted, attacker can control the session.                                           | Mitigated: `timingSafeEqual`, HTTPS recommended, token rotation available.                                                        |
| **R4** | **Race condition in first-admin bootstrap**   | Two simultaneous `/api/sessions` POSTs could create conflicting first sessions.                        | Mitigated: `ON CONFLICT DO UPDATE` + app-level `registry.has()` check + admin token requirement on second+ request.               |
| **R5** | **Redis cache staleness**                     | Optional Redis used for rate limiting; cache may have stale session data.                              | Mitigated: Redis is optional (in-memory fallback); TTL-limited keys; not source of truth.                                         |
| **R6** | **File upload path traversal**                | User uploads malicious file path → execution on server.                                                | Mitigated: `sha256` + `owner_token_hash` validation; `sizeBytes` limit; storage adapter isolation.                                |
| **R7** | **Socket.IO namespace confusion**             | If namespace isolation fails, cross-tool message leakage.                                              | Mitigated: per-`toolId` namespace; message validation via Zod before broadcast.                                                   |
| **O1** | **Password hashing choice**                   | If/when user authentication DB is added, which KDF to use?                                             | Decision: Argon2id (standard, resistant to GPU attacks).                                                                          |
| **O2** | **SMTPS configuration for password recovery** | What SMTP provider? Domain? Required for external deployments.                                         | Decision: optional — local CLI recovery procedure is primary; SMTP is secondary.                                                  |
| **O3** | **Custom role granularity**                   | Should custom roles be per-resource (e.g., `presentation:control:session-abc`) or feature-level?       | Decision: feature-level via `allowedRoles`/`allowedUserIds`; resource-level via `featureAccessTargets`.                           |
| **O4** | **Audit log retention policy**                | How long to keep audit logs? Default: 90 days, configurable via `featureConfigurations.retentionDays`. | Not yet implemented — proposed extension.                                                                                         |

---

## 5. Key Architectural Decisions Summary

1. **Server-side opaque sessions** — No JWTs in localStorage; session identity via `session.id` + `session.publicCode`; identity stored in PostgreSQL, revocable at any time.

2. **HttpOnly/SameSite=Strict cookies** for session tracking — Prevents JS theft and CSRF in cross-site contexts.

3. **Admin bearer token (`MEETSTACK_ADMIN_TOKEN`)** — The sole bootstrap credential; no default credentials; required for all admin actions; rotation requires redeployment.

4. **Zero trust in forwarded headers** — `x-user-role`, `x-workspace-id` never used for authorization; role derived from authenticated token only.

5. **Host token scoping** — Each deck ↔ one `hostTokenHash`; revocable; rotation invalidates old tokens immediately.

6. **Feature-level RBAC via `featureConfigurations`** — `allowedRoles` and `allowedUserIds` JSONB arrays; evaluated by `FeatureAccessService`; system roles hard-coded and cannot be overridden.

7. **First-admin bootstrap is sealed** — After first session, `/api/sessions` registration disabled; no open registration; race-condition protected.

8. **PostgreSQL as source of truth** — All constraints, audit logs, and permissions rooted in Drizzle tables; Redis optional for cache/rate-limiting only.

9. **HTTPS mandatory for public exposure** — `PublicUrlResolver` validates tunnel URLs; `PUBLIC_URL` env var enforced; HSTS header set.

10. **No parallel persistence** — Single source of truth in PostgreSQL; Redis is purely optional cache/rate-limiter; no duplicate data stores.

---

## 6. Write Location

This report has been written to:

```
docs/evolution/v0.2.x/agent-outputs/claude_iam_architecture_threat_model.md
```

As instructed, a concise summary of key architectural decisions and risks will be sent to `a1@wal-desktop` via Facade `send_message`.
