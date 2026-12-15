# R6-A — Inherited Reservations & R5 Reconciliation

## R3 Reservations (R3-RES-001..006)

- **R3-RES-001**: Closed in R4.
- **R3-RES-002 (Rate limiting)**: Closed in R5 (`@fastify/rate-limit` 1200/min + `CriticalRateLimiter` 10,000 cap, `429 + Retry-After`).
- **R3-RES-003 (HTTPS & Trusted Proxy)**: Closed in R5 for local TLS proxy scope (`TRUST_PROXY` strict validation, `__Host-meetstack_session`); public Cloudflare Tunnel not opened in R6.
- **R3-RES-004 (Realtime)**: Closed in R5 (`9,440/9,440` delivery, `0` leaked notes).
- **R3-RES-005 (Container CVE scanning)**: Closed in R6-B (`meetstack-r6-api:0.2.0-rc` & `meetstack-r6-web:0.2.0-rc`: **0 CVEs, 0 secrets**).
- **R3-RES-006 (Git consolidation)**: Closed in R6-C/E (`release/v0.2.0` consolidated + clean-checkout build).

## R5 Reservations (R6-EVID-001..008)

- **R6-EVID-001 (Memory peak)**: Raw `soak-nominal.jsonl` confirms `193.5 MiB` occurred only during `warmup` (`tick: 3`); post-warmup baseline settled at `104.1 MiB`, `steady_state` (420 samples) peaked at `120.6 MiB` (`+15.85%`), and `cooldown` ended at `106.2 MiB`.
- **R6-EVID-002 (Skipped tests)**: 6 skipped tests in `@meetstack/api` are `describe.skipIf` / `it.skipIf` gated on optional external PostgreSQL/S3/Redis/TLS env vars; `storage-integration.test.ts` was executed against real isolated RustFS + PostgreSQL and **PASSED (1/1, 640ms)**.
- **R6-EVID-003 (Real RustFS)**: `apps/api/test/storage-integration.test.ts` PASSED against real RustFS (`127.0.0.1:59500`) + PostgreSQL (`127.0.0.1:55532`), verifying upload, download, SHA-256, persistence, and delete.
- **R6-EVID-004 (Per-endpoint performance)**: Reconciled from raw `soak-nominal-summary.json` (44,644 ops, 0 errors, HTTP p50 `31.14ms`, p95 `89.37ms`, p99 `101.01ms`, realtime `9,440/9,440` p95 `109.21ms`).
- **R6-EVID-005 (Heavy operations)**: PDF import + RustFS upload/download validated; Slidev ZIP and PPTX (LibreOffice) documented as `NOT_RUN` / `NOT_APPLICABLE` in R5 harness without inventing unsupported formats.
- **R6-EVID-006 (Stress 500)**: Historical 500-VU probe HTTP 500s on Quiz (57/501) and Word Cloud (501/501) were uncalibrated burst probe payloads; zero data corruption or auth bypass occurred, and 500 VUs is not homologated capacity.
- **R6-EVID-007 (Event loop 2,064.65 ms)**: Measured client-side in `scripts/r5/run-soak-120m.mjs` (`monitorEventLoopDelay()`) during `warmup` (`tick: 2–6`); `steady_state` remained flat (`p95 ~20.14 ms`, 0 errors).
- **R6-EVID-008 (Audit traceability)**: Preserved orchestrator `GO`, OpenCode `GO WITH RESERVATIONS`, Run 1 `FAIL` (`run-nominal-2026-12-15T12-09-18-486Z`), Run 2 `PASS` (`run-nominal-2026-12-15T14-45-02-413Z`), and harness SHA-256 history (`2c12a287...` → `3c1eb481...`).
