# R3 Threat Model — MeetStack v0.2.0

## 1. Trust Boundaries

1. **Public Audience & Stage Boundary (Untrusted -> Public API/Socket):**
   - Participants join via `/session/:code` or QR code without IAM login.
   - Stage View (`/stage/:code`) displays public slides, raffle winners, quiz/word-cloud/mascot-racer state.
   - **Invariant:** Public routes and public Socket.IO rooms must never expose `speakerNotes`, `hostToken`, future protected slides, or admin diagnostics.
2. **Authenticated Organizer / Admin Boundary (Browser -> API):**
   - Protected via `HttpOnly`, `SameSite=Lax` session cookie (`meetstack_session` on HTTP local; `__Host-meetstack_session` on HTTPS).
   - Mutating requests require `x-csrf-token` matching the session's `csrfSecret` and an allowed `Origin`.
   - **Invariant:** Legacy headers (`x-workspace-id`, `x-user-id`, `x-admin-token`) are stripped on `onRequest` and never trusted as identity.
3. **Local-First HTTP vs HTTPS / Tunnel Boundary:**
   - MeetStack officially supports Local-First LAN HTTP (`http://localhost:3100`, `http://192.168.x.x`) alongside HTTPS/Cloudflare Tunnel.
   - **Invariant:** `Secure` cookies and `Strict-Transport-Security` (HSTS) must only be emitted when `isHttpsRequest(request)` is true (trusted `request.protocol === "https"` or `PUBLIC_URL` starting with `https://`).
4. **Backend -> External Network & Archive Boundary:**
   - Slidev ZIP imports and external URL imports cross into untrusted file/network territory.
   - **Invariant:** ZIPs are extracted in-process via `extractZipSafely` (no shell `unzip`), and outbound fetches use `safeFetchWithRedirectValidation` with DNS pinning.
5. **API -> Internal Infrastructure (PostgreSQL, Redis, RustFS):**
   - Internal services run on an isolated Docker network (`meetstack-r1-network` for validation).

---

## 2. Key Threats & Mitigations Verified in R3

| Threat                                          | Mitigation Verified                                                                                                                                |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Untrusted `X-Forwarded-Proto` spoofing**      | **Fixed (`R3-SEC-001`):** `isHttpsRequest` now relies strictly on Fastify's `trustProxy`-validated `request.protocol === "https"` or `PUBLIC_URL`. |
| **HSTS on plain HTTP Local-First**              | **Fixed (`R3-SEC-002`):** Helmet `hsts: false` + `onSend` hook emits HSTS only when `isHttpsRequest(request)` is true.                             |
| **Permissive `corsOrigin: true` in production** | **Fixed (`R3-SEC-003`):** `buildCorsOriginAllowlist` and `realtime.ts` reject boolean `true` when `NODE_ENV === "production"`.                     |
| **CSRF & Cross-Session Token Reuse**            | `assertValidCsrf` validates `x-csrf-token` with `timingSafeEqualString` against `request.auth.csrfSecret` and checks `Origin`.                     |
| **Privilege Escalation / Broken RBAC**          | `classifyHttpRoute` enforces deny-by-default (`modules.manage` fallback) + `AuthorizationService` role/permission checks.                          |
| **Zip Slip / Zip Bomb / Symlink Escape**        | `zip-guard.ts` inspects Central Directory, rejects symlinks/`..`/absolute paths, and enforces streaming byte limits.                               |
| **SSRF / DNS Rebinding**                        | `ssrf-guard.ts` blocks private/reserved IPv4/IPv6, numeric/octal/hex literals, non-HTTPS, and pins resolved IP.                                    |
