# R5-J — Performance Findings

## 1. R5-PERF-001 — Synchronous `fsyncSync` Serialization Under 100-Way Admin Burst

- **Evidence:** `/tmp/meetstack-r5-evidence/http/r5-perf-001-analysis.json`
- **Observation:** Under a synthetic 100-way concurrent `PATCH /api/settings/preferences` admin burst (`2,532` bytes payload × `100` iterations = `185.15 ms` total):
  - `jsonStringify`: `0.016 ms` avg
  - `openAndWriteSync`: `0.044 ms` avg
  - `fsyncSyncAndClose`: **`1.736 ms` avg** (`173.63 ms` total — 93.8% of write time)
  - `renameSync`: `0.045 ms` avg
- **Assessment:** `fsyncSync` serializes on the Node.js event loop, causing `~380–626 ms` p50–p99 under a 100-way concurrent admin settings burst. This is **intentional R4 durability behavior** (atomic JSON store crash-safety). No unsafe `fsync` removal was applied. Nominal participant workloads across all 5 modules remain well within budgets (`p95 ≤ 100.01 ms`).

---

## 2. R5-SOAK-001 — Soak Harness Word-Cloud Submission Limit (Resolved)

- **Observation:** Run 1 (`run-nominal-2026-12-15T12-09-18-486Z`) failed with `412` HTTP `400` responses on `POST /api/public/word-cloud-sessions/:id/responses` (`0` 5xx, `0` 429).
- **Root Cause:** `WordCloudQuestionSchema` defaults `maxSubmissionsPerParticipant` to `3` (`20 × 3 = 60` max). The soak harness sent `472` submissions to 1 question.
- **Resolution:** Fixed in `scripts/r5/run-soak-120m.mjs` (5 questions × 20 max submissions = 2,000 capacity). Run 2 (`run-nominal-2026-12-15T14-45-02-413Z`) completed with `0` errors.

---

## 3. R3 Reservations Verified in R5

- **R3-RES-002 (Rate Limiting):** Verified in `r5h-failure-and-ratelimit.json` (`429`, `Retry-After: 60s`, natural expiry, `201` recovery) and code inspection of `CriticalRateLimiter`.
- **R3-RES-003 (HTTPS / Trusted Proxy / Cookies):** Verified in `r5f-network-tls.json` & `supplemental/r5f-tls-cookies-proxy.json` (HTTP LAN, trusted HTTPS HSTS, untrusted spoof blocked, `__Host-meetstack_session` Secure cookies).
- **R3-RES-004 (Realtime Delivery & Reconnect):** Verified in `r5d-realtime.json` (100/100 WS, reconnection storm p95 `190.94–213.94 ms`) and `supplemental/r5d-realtime-delivery.json` (100/100 E2E delivery).
