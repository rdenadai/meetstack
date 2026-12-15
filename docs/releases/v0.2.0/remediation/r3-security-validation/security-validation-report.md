# R3 Security Validation Report

## 1. Domain Validation Summary (Stages 2–9)

- **IAM & Sessions (Stage 2):** Argon2id password hashing (`packages/core/src/iam/password.ts`); constant-time bootstrap token validation & idempotent 409 rejection; `HttpOnly; SameSite=Lax; Path=/` cookies without `Secure` on Local-First HTTP; immediate session revocation on logout (`200` -> `/api/auth/me` `401`); IAM fixture cache (`e2e/helpers/real-integration.ts`) uses `0700` dir, `0600` atomic files, per-campaign scope.
- **RBAC & Workspace Isolation (Stage 3):** Deny-by-default `classifyHttpRoute`, `AuthorizationService`, forged legacy headers (`x-workspace-id`, `x-user-id`, `x-admin-token`) stripped/rejected (`401`), `core-iam.real.spec.ts` validates workspace boundaries (`403`) & viewer RBAC (`403`).
- **Realtime Security (Stage 4):** Socket.IO origin allowlist, `30/60s` rate limit, `bindSocketIdentity` + `auth:revoked` disconnect; `speakerNotes` and `hostToken` strictly isolated to host rooms; verified by `@real-integration` Socket.IO specs.
- **CSRF, CORS & HTTP Security (Stage 5):** Validated directly against Docker API `127.0.0.1:3102`: missing/invalid/cross-session CSRF token -> `403`; disallowed `Origin` -> `403`; valid token + allowed `Origin: http://localhost:3100` -> `201`; CORS `OPTIONS` allows `http://localhost:3100` (`204`) and rejects `https://evil.example.com`; `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, HSTS absent on HTTP local (`R3-SEC-002` fixed).
- **Rate Limiting (Stage 6):** Global `@fastify/rate-limit` (`1200/min`), login (`10/900s` per IP & email), bootstrap (`5/900s`), diagnostics (`60/60s`), Socket.IO (`30/60s`), `CriticalRateLimiter` with Redis + local fallback.
- **Upload, Archive, External Imports & RustFS (Stage 7):** `extractZipSafely` (`zip-guard.ts`) wired into Slidev import; `safeFetchWithRedirectValidation` (`ssrf-guard.ts`) wired into external URL import; RustFS bearer token hashed (SHA-256) with constant-time owner comparison and presigned URLs.
- **Infrastructure & Secrets (Stage 8):** Non-root `nodejs` (`1001`) and `nginx-unprivileged` (`nginx`), healthchecks, no Docker socket, `LOGGER_REDACT_PATHS`, no secrets in `/health/live` or diagnostics.
- **Supply Chain (Stage 9):** `pnpm audit --prod --audit-level=high` and `--audit-level=moderate` both returned `No known vulnerabilities found` (exit 0). Limitation: OS-level container CVE scanning (e.g. Trivy) was not executed; only Node production dependencies were audited.

---

## 2. Security Acceptance Matrix (19 Domains)

| Domínio                | Resultado                          | Evidência Principal                                                                                              |
| ---------------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Candidate Integrity    | **PASS (WITH RESERVATION)**        | `HEAD d5a9c505` + SHA256s + rebuilt `meetstack-r1` images; uncommitted worktree (`R3-SEC-005`).                  |
| IAM & Sessions         | **PASS**                           | Live `meetstack-r1` probes + `R3-SEC-001` fixed + `phase1b2-identity-auth.test.ts`.                              |
| RBAC & Capabilities    | **PASS**                           | `classifyHttpRoute` deny-by-default + `core-iam.real.spec.ts` + `phase1b3-rbac-authorization.test.ts`.           |
| Workspace Isolation    | **PASS**                           | `x-workspace-id` stripped in `onRequest` + `core-iam.real.spec.ts` (403 foreign workspace).                      |
| Realtime Authorization | **PASS**                           | `realtime.ts` `bindSocketIdentity` + `auth:revoked` + `live-raffle.real.spec.ts` Socket.IO.                      |
| CSRF                   | **PASS**                           | Live Docker `127.0.0.1:3102` matrix: missing/invalid/cross-session/bad-Origin -> `403`; valid -> `201`.          |
| CORS                   | **PASS**                           | Live `OPTIONS` + `R3-SEC-003` production `corsOrigin: true` guard.                                               |
| HTTP Security          | **PASS**                           | Nginx & Helmet headers + `R3-SEC-002` HSTS HTTPS-only verified live.                                             |
| Rate Limiting          | **PASS**                           | `CriticalRateLimiter` + `auth-routes.ts` (`10/900s`, `5/900s`) + `settings-routes.ts` (`60/60s`).                |
| Upload Security        | **PASS**                           | `presentation-import-routes.ts` + `storage-routes.ts` + `presentation-import.test.ts`.                           |
| Archive Extraction     | **PASS**                           | `zip-guard.ts` `extractZipSafely` wired into Slidev import (Zip Slip, symlink, size/ratio).                      |
| External Imports       | **PASS**                           | `ssrf-guard.ts` `safeFetchWithRedirectValidation` wired into URL import (HTTPS, DNS pin).                        |
| Object Storage         | **PASS**                           | RustFS `S3StorageAdapter` + SHA-256 bearer token + constant-time owner check.                                    |
| Docker Security        | **PASS**                           | Non-root `nodejs`/`nginx`, healthchecks, no Docker socket, isolated `meetstack-r1`.                              |
| Secrets Management     | **PASS (WITH RESERVATION)**        | `LOGGER_REDACT_PATHS`, no leaked secrets; synthetic R1 values in `docker-compose.validation.yml` (`R3-SEC-004`). |
| Supply Chain           | **PASS (WITH LIMITATION)**         | `pnpm audit --prod` high & moderate: 0 vulns; container OS CVE scanner not run.                                  |
| Quality Gates          | **PASS**                           | 8/8 gates exit 0 (`lint`, `format:check`, `typecheck`, `test`, `build`, `audit` x2, `orchestration-test`).       |
| Functional Regression  | **PASS**                           | Campaign A: `81/81` PASS (`PW_WORKERS=1`); Campaign B: `81/81` PASS (`PW_WORKERS=2`), `PW_RETRIES=0`.            |
| Independent Audit      | **COMPLETED (NO-GO UNTIL COMMIT)** | OpenCode (`Bit-Audit`, `FREE_ONLY`): behavioral fixes verified (`17/17` + live), release gated on commit.        |

---

## 3. R3 Evidence Closure Reconciliation

- **Targeted Security Vitest Suites (`closure-vitest.log`):** `8` passed, `1` conditionally skipped (`storage-integration.test.ts` when `S3_ENDPOINT` is unset in unit env); **69 passed, 2 skipped** (`EXIT=0`).
- **Runtime Probes (`closure-runtime-probes.log`):**
  - **Rate Limiting (`VERIFIED_RUNTIME`):** `POST /api/auth/bootstrap` returned `409,409,409,409,409,429` with `Retry-After: 900`; Redis key verified in `meetstack-r1-redis` and cleaned up.
  - **Storage / Uploads (`VERIFIED_RUNTIME` + `VERIFIED_AUTOMATED_TEST`):** Unauthenticated `POST /api/presentations/import/pdf` rejected (`401`); authenticated synthetic PDF route reached (`404` resource not found); `presentation-import.test.ts`, `storage.test.ts`, and `storage-routes-gaps.test.ts` all pass.
  - **HTTP/HTTPS & `PUBLIC_URL` Coexistence:** `isHttpsRequest` returns `true` when `request.protocol === "https"` (via `trustProxy`) or when `PUBLIC_URL` starts with `https://`. Documented contract: if `PUBLIC_URL=https://...` is set while LAN HTTP is also used, `Secure` cookies and HSTS are emitted; for pure Local-First HTTP, keep `PUBLIC_URL` as `http://...`.
  - **Container Scanning (`NOT_VALIDATED`):** `trivy`, `grype`, `syft`, `snyk`, `dockle`, `osv-scanner`, and `docker scout` are all `NOT INSTALLED` locally. OS-level container CVE scanning remains unvalidated; Node production dependencies passed `pnpm audit --prod` (`high` & `moderate`: 0 vulnerabilities).
