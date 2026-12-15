# R3 Authorization Matrix — MeetStack v0.2.0

Built strictly from the implemented roles and permissions in `packages/core/src/iam/rbac-catalog.ts`, `packages/core/src/iam/authorization.ts`, and `apps/api/src/authorization-middleware.ts`.

## 1. Role & Context Matrix

| Context / Role                       | Public Catalog & Audience (`/api/tools`, `/api/presentations/:code/public`, `/api/sessions/:code`) | Self-Service (`/api/auth/me`, `/api/settings/preferences`) | Session & Module Operations (`raffle.manage`, `presentations.create`, `quiz.operate`, `wordcloud.moderate`) | Admin IAM / RBAC / Modules / Settings (`users.manage`, `roles.manage`, `modules.manage`, `settings.manage`) |
| ------------------------------------ | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Guest (Unauthenticated)**          | **ALLOW** (200)                                                                                    | **DENY** (401)                                             | **DENY** (401; or scoped `hostToken` where `allowSessionTokenDelegate` applies)                             | **DENY** (401)                                                                                              |
| **Viewer**                           | **ALLOW** (200)                                                                                    | **ALLOW** (200)                                            | **DENY** (403)                                                                                              | **DENY** (403)                                                                                              |
| **Organizer**                        | **ALLOW** (200)                                                                                    | **ALLOW** (200)                                            | **ALLOW** (200/201)                                                                                         | **DENY** (403)                                                                                              |
| **Administrator**                    | **ALLOW** (200)                                                                                    | **ALLOW** (200)                                            | **ALLOW** (200/201)                                                                                         | **ALLOW** (200/201)                                                                                         |
| **Authorized Workspace (`default`)** | **ALLOW** (200)                                                                                    | **ALLOW** (200)                                            | **ALLOW** per role                                                                                          | **ALLOW** per role                                                                                          |
| **Foreign Workspace (unlinked)**     | N/A                                                                                                | **DENY** (403)                                             | **DENY** (403)                                                                                              | **DENY** (403)                                                                                              |

---

## 2. Module & Endpoint Enforcement Summary

- **Deny-by-Default:** `classifyHttpRoute` (`apps/api/src/authorization-middleware.ts`) classifies every HTTP route; any unmatched route defaults to `PERMISSION_REQUIRED` (`modules.manage`).
- **Legacy Header Rejection:** `registerAuthSessionHook` (`apps/api/src/auth-middleware.ts:169`) deletes `x-workspace-id` on every `onRequest` and only repopulates it from verified `request.auth.workspaceId`. Forged `x-user-id` / `x-admin-token` headers are ignored (`401`).
- **CRM (`apps/api/src/crm-routes.ts`):** Strictly gated behind `crm.manage` (`401`/`403` for Guest/Viewer).
- **Socket.IO (`apps/api/src/realtime.ts`):** Host connections pass through `bindSocketIdentity`, which validates IAM session cookies + `AuthorizationService` permissions (`raffle.operate`, `presentations.operate`, `quiz.operate`, `wordcloud.moderate`) and disconnects immediately on `auth:revoked` or session expiry.

---

## 3. 5-Module Realtime Transport Matrix (R3 Closure)

| Module                 | Official Transport                            | Namespace / Endpoint  | Runtime Probe (`meetstack-r1`)                                                          |
| ---------------------- | --------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------- |
| **Live Raffle**        | Socket.IO                                     | `/`                   | Unauthenticated host `REJECTED:Acesso à sessão recusado` (`VERIFIED_RUNTIME`)           |
| **Live Presentations** | Socket.IO                                     | `/presentations`      | Unauthenticated host `REJECTED:Acesso à sessão recusado` (`VERIFIED_RUNTIME`)           |
| **Live Quiz**          | Socket.IO + HTTP polling fallback             | `/quiz`               | Unauthenticated host `REJECTED:Acesso à sessão de quiz recusado` (`VERIFIED_RUNTIME`)   |
| **Word Cloud**         | HTTP polling (frontend) / Socket.IO (backend) | `/word-cloud`         | Unauthenticated host `REJECTED:Invalid namespace` on `/word-cloud` (`VERIFIED_RUNTIME`) |
| **Mascot Racer**       | HTTP polling                                  | `/api/mascot-racer/*` | Covered by `mascot-racer.real.spec.ts` (`VERIFIED_RUNTIME`)                             |
