# R3 Security Findings Register

| ID           | Título                                                           | Superfície                                           | Severidade          | Status                                                    |
| ------------ | ---------------------------------------------------------------- | ---------------------------------------------------- | ------------------- | --------------------------------------------------------- |
| `R3-SEC-001` | `isHttpsRequest` confiava em `x-forwarded-proto` bruto           | `apps/api/src/auth-middleware.ts`                    | Medium              | **Verified** (Fixed & Independently Reproduced)           |
| `R3-SEC-002` | `@fastify/helmet` emitia HSTS incondicionalmente em HTTP local   | `apps/api/src/server.ts`                             | Medium              | **Verified** (Fixed & Independently Reproduced)           |
| `R3-SEC-003` | `corsOrigin: true` permitido em produção                         | `apps/api/src/server.ts`, `apps/api/src/realtime.ts` | Medium              | **Verified** (Fixed & Independently Reproduced)           |
| `R3-SEC-004` | Segredos sintéticos em `infra/docker-compose.validation.yml`     | `infra/docker-compose.validation.yml`                | Low / Informational | **Confirmed** (Disposable R1 values; untracked)           |
| `R3-SEC-005` | Exclusão de `docker-compose.yml` raiz e artefatos não commitados | Git working tree                                     | Informational       | **Confirmed** (Maintainer commit required before release) |

---

## Detailed Records

### R3-SEC-001 — `isHttpsRequest` trusted raw `x-forwarded-proto`

- **Superfície:** `apps/api/src/auth-middleware.ts:56-64`
- **Severidade:** Medium
- **Status:** Verified
- **Evidência:** Audit static inspection showed `isHttpsRequest` read `request.headers["x-forwarded-proto"]` directly, bypassing Fastify's `trustProxy` validation.
- **Impacto:** Untrusted client sending `X-Forwarded-Proto: https` over plain HTTP could trigger `__Host-` / `Secure` cookies or HSTS.
- **Causa raiz:** Manual header inspection instead of relying on Fastify's `request.protocol`.
- **Correção:** Removed raw `x-forwarded-proto` check; `isHttpsRequest` now checks `request.protocol === "https" || Boolean(process.env.PUBLIC_URL?.startsWith("https://"))`.
- **Regressão:** `apps/api/test/phase1b1-security-hardening.test.ts` (spoofed `x-forwarded-proto: https` test).
- **Validação independente:** OpenCode (`Bit-Audit`) verified `auth-middleware.ts:56` and `17/17` Vitest pass.

### R3-SEC-002 — Unconditional HSTS on plain HTTP Local-First

- **Superfície:** `apps/api/src/server.ts:474-500`
- **Severidade:** Medium
- **Status:** Verified
- **Evidência:** Live probe `GET http://127.0.0.1:3102/health/live` returned `strict-transport-security: max-age=31536000; includeSubDomains` on plain HTTP.
- **Impacto:** Violates Local-First HTTP mode by instructing browsers to upgrade future LAN/localhost HTTP requests to HTTPS.
- **Causa raiz:** `@fastify/helmet` default HSTS enabled without checking `isHttpsRequest(request)`.
- **Correção:** Configured `hsts: false` in `helmet` and added `onSend` hook emitting `Strict-Transport-Security` only when `isHttpsRequest(request)` is true.
- **Regressão:** `apps/api/test/phase1b1-security-hardening.test.ts` + live probe `R3-SEC-002 HSTS on plain HTTP /health/live: null`.
- **Validação independente:** OpenCode (`Bit-Audit`) probed `http://127.0.0.1:3102/health/live` and confirmed absence of HSTS header.

### R3-SEC-003 — `corsOrigin: true` allowed in production

- **Superfície:** `apps/api/src/server.ts:144-150`, `apps/api/src/realtime.ts:178-196`
- **Severidade:** Medium
- **Status:** Verified
- **Evidência:** `buildCorsOriginAllowlist(true)` returned `"allow-all"` even when `NODE_ENV === "production"`, and `realtime.ts` `isAllowedOrigin` returned `true` for `corsOrigin === true` in production.
- **Impacto:** Misconfiguration of `CORS_ORIGIN=true` in production would disable origin restrictions.
- **Causa raiz:** Missing `process.env.NODE_ENV !== "production"` guard on boolean `true` path.
- **Correção:** Guarded `corsOrigin === true` with `process.env.NODE_ENV !== "production"` in both `server.ts` and `realtime.ts`.
- **Regressão:** `apps/api/test/phase1b1-security-hardening.test.ts`.
- **Validação independente:** OpenCode (`Bit-Audit`) verified both `server.ts:148` and `realtime.ts:196`.

### R3-SEC-004 — Synthetic validation secrets in `infra/docker-compose.validation.yml`

- **Superfície:** `infra/docker-compose.validation.yml:6-8,20-21,30-37`
- **Severidade:** Low / Informational
- **Status:** Confirmed (Non-blocking)
- **Evidência:** Disposable R1 values (`r1_postgres_secret`, `r1_storage_secret`, `r1-bootstrap-token`) are plaintext in the validation override.
- **Impacto:** None in production (isolated validation override only); excluded from production compose.

### R3-SEC-005 — Uncommitted working-tree state & root `docker-compose.yml` deletion

- **Superfície:** Git working tree (`D docker-compose.yml`, `129` modified, `66` untracked)
- **Severidade:** Informational
- **Status:** Confirmed (Release-gating for shipping, non-blocking for R3 validation)
- **Evidência:** `HEAD d5a9c505` does not contain the R2/R3 remediations; OpenCode flagged `NO-GO` for shipping until committed.
