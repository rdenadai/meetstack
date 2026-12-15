# R3 Security Baseline & Candidate Integrity

## 1. Frozen Candidate Identity

- **Git HEAD:** `d5a9c505238ffadd5ac907e0ac35657b4b540f9e` (`origin/main`)
- **Working Tree State:** Dirty (`129` modified, `1` staged `A packages/core/src/iam/repository.ts`, `1` deleted `D docker-compose.yml`, `66` untracked entries including `infra/`, `scripts/r2-e2e.mjs`, `e2e/helpers/real-integration.ts`, `e2e/real-integration/*.spec.ts`, `apps/api/src/security/*.ts`).
- **Lockfile SHA256:** `8e2bcbd67d6e5d69c473699ad19df0bba364ad94b112bef6f2ff888bfca5d887  pnpm-lock.yaml`
- **Rebuilt Isolated Docker Images (`meetstack-r1`):**
  - `meetstack-r1-api:latest`: `fba80fc5adce` (`sha256:fba80fc5adce28582611f47a4ee7dd1944e7fabef62326c758349840cf1752ae`)
  - `meetstack-r1-web:latest`: `5985c1b251b7` (`sha256:5985c1b251b7bf39fb3643873d6b6bc5c0f80a0328165135089591b4d5fed79a`)
- **Key Remediated & Baseline File SHA256s:**
  - `0e3a783c35290b3107ed725d0f3c24a060f26ad7636b2d13720e13620d2f3c65  apps/api/src/auth-middleware.ts`
  - `3790055177f647c4ad57b47e5c1b36a3bf36f1c5c569768278ad94aa6e9e67b0  apps/api/src/server.ts`
  - `e135b1033757b9959a0697a445bebc235f1e067ceda7bfab19b304900139aa94  apps/api/src/realtime.ts`
  - `4cdcc5bb8f4ae4e4cceafcf248c9e0f972a5ce55bda86a2973e2aa1678329356  apps/api/test/phase1b1-security-hardening.test.ts`
  - `9f1049aa837924c8674852384890ab724d76afc0c6cdcfc60a9eeaa389ab9e59  infra/docker-compose.yml`
  - `c11b6518c24a7f9e716cc122897492ba7d8f965bd30461d29d9f490d063f95ec  infra/docker-compose.validation.yml`
  - `6864a3110cc816ebeac88441fe976be70933d4cede3160e64ab2668cdc96450d  scripts/r2-e2e.mjs`
  - `bc57793458a5af5a5bf27c665af914860df19b4ef794dc81bae1e814d1d3b278  packages/core/src/iam/repository.ts`
- **Playwright Inventory:** `81` tests in `29` files (`46` `@mocked-functional`, `27` `@local-application`, `8` `@real-integration`).

---

## 2. Inherited R2 Reservations Classification

| Item                                                                                                                       | Classification                                                                                                                                                           | Resolution / Maintainer Action                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `D docker-compose.yml`                                                                                                     | **Intentional migration to `infra/docker-compose.yml`**, but deletion is uncommitted in working tree (`R3-SEC-005`). `Makefile` already uses `infra/docker-compose.yml`. | Preserved untouched. Maintainer must commit the deletion and update stale doc references (`docs/README.md`, etc.). |
| `A packages/core/src/iam/repository.ts`                                                                                    | **Pre-existing staged file** containing Postgres IAM repository implementation.                                                                                          | Preserved untouched. Must be included in maintainer's release commit.                                              |
| Untracked runner/helpers/specs (`scripts/r2-e2e.mjs`, `e2e/helpers/real-integration.ts`, `e2e/real-integration/*.spec.ts`) | **Active R2/R3 validation infrastructure** required for reproducible E2E campaigns.                                                                                      | Preserved untouched. Must be committed by maintainer.                                                              |
| `apps/api/src/storage-routes.ts.bak` / `.tmp`                                                                              | **Local scratch artifacts** (gitignored, not in container builds).                                                                                                       | Preserved untouched; safe to clean up by maintainer.                                                               |
| Historical vs final results in R2 docs                                                                                     | **Documentation hygiene**.                                                                                                                                               | R3 docs strictly separate historical R1/R2 results from final frozen R3 candidate results.                         |

---

## 3. Security Surface Inventory

| Surface                     | Status                    | Implementation / Entrypoint                                                             | Trust Boundary / Controls                                                                              |
| --------------------------- | ------------------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| **HTTP API & Auth**         | Real                      | `apps/api/src/server.ts`, `auth-middleware.ts`, `auth-routes.ts`                        | Cookie sessions (`HttpOnly`, `SameSite=Lax`), CSRF (`x-csrf-token` + `Origin`), Argon2id, rate limits. |
| **RBAC & Workspaces**       | Real                      | `packages/core/src/iam/*`, `apps/api/src/authorization-middleware.ts`, `rbac-routes.ts` | Deny-by-default `classifyHttpRoute`, `AuthorizationService`, forged `x-workspace-id` stripped.         |
| **Realtime (Socket.IO)**    | Real                      | `apps/api/src/realtime.ts`                                                              | Origin allowlist, rate limit (`30/60s`), `hostToken` + IAM `bindSocketIdentity`, `auth:revoked`.       |
| **Uploads & Slidev ZIP**    | Real                      | `apps/api/src/presentation-import-routes.ts`, `security/zip-guard.ts`                   | `extractZipSafely` (Zip Slip, symlink, entry/size/ratio limits).                                       |
| **External Imports (SSRF)** | Real                      | `apps/api/src/presentation-import-routes.ts`, `security/ssrf-guard.ts`                  | `safeFetchWithRedirectValidation` (HTTPS-only, private/reserved IP & DNS pinning).                     |
| **Object Storage (RustFS)** | Real                      | `apps/api/src/storage-routes.ts`, `packages/core/src/storage/*`                         | SHA-256 hashed bearer token, constant-time owner check, presigned URLs.                                |
| **Feature Flags & Modules** | Real                      | `apps/api/src/feature-guard.ts`, `feature-routes.ts`                                    | Backend `FeatureAccessService` enforcement + `RouteFeatureBoundary` UI.                                |
| **Settings & Diagnostics**  | Real                      | `apps/api/src/settings-routes.ts`, `module-settings-routes.ts`                          | Admin-only diagnostics (`audit.read`/`settings.manage`), rate-limited, no secrets leaked.              |
| **Docker & Nginx**          | Real                      | `infra/docker-compose*.yml`, `apps/api/Dockerfile`, `apps/web/Dockerfile`, `nginx.conf` | Non-root `nodejs` (`1001`) & `nginx` (`nginx-unprivileged`), healthchecks, no Docker socket.           |
| **Cloudflare Tunnel**       | Optional / Disabled in R1 | `infra/docker-compose.yml` (`tunnel` profile), `TUNNEL_MODE=off` in validation          | Isolated container; disabled in `meetstack-r1` (`profiles: [never-start]`).                            |
| **CRM / Layer 2 ERP**       | Minimal Shell (Phase 0)   | `apps/api/src/crm-routes.ts`                                                            | Protected by `crm.manage` permission; not expanded in R3.                                              |

---

## 4. Deterministic Candidate Manifest & Git Consolidation Proposal (R3 Closure)

- **Manifest File:** `/tmp/meetstack-r3-evidence/candidate-manifest.json`
- **Git Index Counts:** `1` staged (`packages/core/src/iam/repository.ts`), `128` modified, `1` deleted (`docker-compose.yml`), `219` untracked release-relevant files, `4,641` untracked local-only files (`4,630` in `scripts/benchmark/venv/`, plus root scratch reports, `.bak`/`.tmp`, and scraper scripts).
- **Stack Image Digests:**
  - `meetstack-r1-api:latest`: `fba80fc5adce` (`sha256:fba80fc5adce28582611f47a4ee7dd1944e7fabef62326c758349840cf1752ae`)
  - `meetstack-r1-web:latest`: `5985c1b251b7` (`sha256:5985c1b251b7bf39fb3643873d6b6bc5c0f80a0328165135089591b4d5fed79a`)
  - `postgres:16-alpine`: `aa6cb33cf4c1` (`sha256:aa6cb33cf4c19c765cefcf48d96176258800870a9a1e930ad126200f9d825139`)
  - `redis:7-alpine`: `7f7d30b7fdd0` (`sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe`)
  - `rustfs/rustfs:1.0.6`: `ee717072290b` (`sha256:ee717072290bec9b11abfc0365f8310b00df1cd9b3639943edae47bdef05044a`)
  - `cloudflare/cloudflared:2026.10.2`: `0e56c13c7058` (`sha256:0e56c13c7058fcef9c4f0e7d83372f82330548dbf8f8b366f3d8b506526d93b2`)

### Review-Only Git Consolidation Proposal (Not Executed)

1. **`.gitignore` Additions:** Add `scripts/benchmark/venv/`, `*.bak`, `*.tmp`, and local scratch reports (`RBAC_AUDIT_REPORT.md`, `RELATORIO_FINAL.md`, `audit-results*.md`, `debug_storage.mjs`, `test_roles_verify.ts`).
2. **Commit 1 — Infrastructure & Compose Migration:** Stage `D docker-compose.yml`, `infra/` (non-secret files), `Makefile`, `apps/api/Dockerfile`, `apps/web/Dockerfile`, `apps/web/nginx.conf`.
3. **Commit 2 — Core IAM, Security & Backend:** Stage `packages/core/src/iam/repository.ts`, `packages/`, `modules/`, `apps/api/src/`.
4. **Commit 3 — Web, E2E & Release Docs:** Stage `apps/web/src/`, `e2e/`, `scripts/r2-e2e.mjs`, `scripts/r1-auth-smoke.mjs`, `docs/releases/v0.2.0/`.
