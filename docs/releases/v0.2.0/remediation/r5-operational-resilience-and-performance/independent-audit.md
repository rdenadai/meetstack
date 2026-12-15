# R5-J — Independent Audit Report (OpenCode FREE_ONLY)

- **Auditor:** `Bit-R5-Audit` (`a37@wal-desktop`, OpenCode, strictly `FREE_ONLY` $0.00)
- **Date:** `2026-12-15`
- **Target:** `meetstack-r5` (`http://127.0.0.1:3502` / `http://127.0.0.1:3500`)
- **Auditor Verdict:** `GO WITH RESERVATIONS` (zero product regressions; 3 traceability observations)

---

## 1. Actively Reproduced by Auditor

1. **Nominal Soak Raw Verification (`run-nominal-2026-12-15T14-45-02-413Z`):** Confirmed `pass: true`, `exitCode: 0`, `44,644` ops, `0` errors (`0%`), `100` distinct participants, `7,200s` steady state across `484` lines of `soak-nominal.jsonl`, `100%` realtime delivery, `0` OOM, `0` lost confirmed ops, `0` secret leaks.
2. **Historical Run 1 (`run-nominal-2026-12-15T12-09-18-486Z`):** Confirmed `412` errors (`0.923%`) 100% concentrated on `POST /api/public/word-cloud-sessions/:id/responses`, zeroed in Run 2 (`412 → 0`).
3. **Smoke Benchmark Reproduction (`run-smoke-2026-12-15T17-11-11-308Z`):** `pass: true`, `464` ops, `0` errors, p50 `21.29ms` / p95 `78.85ms` / p99 `98.75ms`.
4. **Realtime Reconnection (`r5d-realtime.mjs`):** `pass: true`, `100/100` connected, reconnection storm `100/100` (p95 `190.94ms`), `notesLeaked: false`, `crossSessionLeaked: false`, `unauthEventRejected: true`.
5. **Concurrency & Persistence (`r5g-persistence.mjs`):** `pass: true`, `50/50` concurrent word-cloud ops persisted across API restart, `7/7` store checksums valid, all 5 `meetstack-r5-*` containers healthy post-restart.

---

## 2. Documentarily Inspected by Auditor

6. **Rate Limiting:** `@fastify/rate-limit` (`1200/min`, `/health/live` exempt) + `CriticalRateLimiter` (`apps/api/src/critical-rate-limiter.ts`, `10,000` capacity, 29 call sites, `429 + Retry-After`).
7. **HTTPS & Trusted Proxy:** `DEFAULT_TRUST_PROXY=["127.0.0.1","::1"]`, `resolveTrustProxy` rejects `""`, `"*"`, booleans; `env.ts` enforces `https:` for public/external URLs; `__Host-meetstack_session` (`Secure+HttpOnly+SameSite=Lax+Path=/`) on HTTPS.
8. **Quality Gates (`final-*.log`):** All 8 gates verified passing.
9. **Campaigns A & B (`campaign-{a,b}.log`):** Both `81` passed, `0` failures/errors/retries/skips.
10. **Candidate Manifest (`final-candidate-manifest.json`):** `headMatch: true`, `pnpmLockMatch: true`, all 5 `dist` hashes and 5 `meetstack-r5-*` containers match.

---

## 3. Disposition of Auditor Traceability Observations

- **R1 (Harness hash drift):** `scripts/r5/run-soak-120m.mjs` hash changed from `2c12a287…` to `3c1eb481…` due to the maintainer-authorized harness-only fix (`maxSubmissionsPerParticipant`). Zero product code changed.
- **R2 (`mainChecks` schema):** Fixed in `final-candidate-manifest.json` to compare `meetstack-api` and `meetstack-web` against `pre-soak-candidate-manifest.json`'s `mainInstallationCheck.currentMainContainers`, confirming `idMatch: true` and `imgMatch: true` for both.
- **R3 (`R3-RES-002/003/004`):** Mapped explicitly in `performance-findings.md` to their R5 verification artifacts (`r5h-failure-and-ratelimit.json`, `r5f-network-tls.json`, `r5d-realtime.json`).
