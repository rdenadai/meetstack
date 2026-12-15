# R3 Remediation Report

Three confirmed security findings (`R3-SEC-001`, `R3-SEC-002`, `R3-SEC-003`) were remediated by **Codex (`Nickel-R3-Sec`, `a29@wal-desktop`)** with minimal, targeted diffs.

## 1. Files Modified

1. `apps/api/src/auth-middleware.ts` (`R3-SEC-001`)
   - `isHttpsRequest(request)` now relies strictly on `request.protocol === "https" || Boolean(process.env.PUBLIC_URL?.startsWith("https://"))`; raw `x-forwarded-proto` header inspection removed.
2. `apps/api/src/server.ts` (`R3-SEC-002`, `R3-SEC-003`)
   - Configured `@fastify/helmet` with `hsts: false` and added an `onSend` hook that sets `Strict-Transport-Security: max-age=31536000; includeSubDomains` only when `isHttpsRequest(request)` is true.
   - Guarded `corsOrigin === true` in `buildCorsOriginAllowlist` with `process.env.NODE_ENV !== "production"`.
3. `apps/api/src/realtime.ts` (`R3-SEC-003`)
   - Guarded `corsOrigin === true` in `isAllowedOrigin` with `process.env.NODE_ENV !== "production"`.
4. `apps/api/test/phase1b1-security-hardening.test.ts`
   - Added 3 targeted regression tests covering untrusted `x-forwarded-proto: https`, plain-HTTP vs HTTPS HSTS emission, and production `corsOrigin: true` rejection.

## 2. Post-Fix Verification

- **Unit/Integration:** `pnpm --filter @meetstack/api test test/phase1b1-security-hardening.test.ts` -> **17/17 PASS** (reproduced by both Antigravity and OpenCode).
- **Live Rebuilt `meetstack-r1` (`127.0.0.1:3102`):**
  - `GET /health/live` -> `Strict-Transport-Security: null` on plain HTTP.
  - `POST /api/auth/login` -> `200`, `meetstack_session` with `HttpOnly; SameSite=Lax; Path=/` (no `Secure` on plain HTTP).
  - `POST /api/sessions` with valid CSRF + allowed `Origin: http://localhost:3100` -> `201`.
  - `POST /api/auth/logout` -> `200`, subsequent `GET /api/auth/me` -> `401`.
