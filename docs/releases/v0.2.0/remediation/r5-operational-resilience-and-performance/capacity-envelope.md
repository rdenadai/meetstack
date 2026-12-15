# R5-J — Capacity Envelope

## 1. Proven Capacity vs. Supplemental Characterized Capacity

| Tier         | Participants        | Workload                                                   | Status                                | Classification        |
| ------------ | ------------------- | ---------------------------------------------------------- | ------------------------------------- | --------------------- |
| **Smoke**    | `25`                | 5-module lifecycle + soak smoke                            | **PASS** (0% errors)                  | **Proven Capacity**   |
| **Nominal**  | `100` (`20`/module) | **120-min steady-state soak** (`44,644` ops)               | **PASS** (0% errors, all budgets met) | **Proven Capacity**   |
| **Elevated** | `250`               | Short lifecycle / load characterization                    | Characterized                         | **Supplemental Only** |
| **Stress**   | `500`               | Preliminary burst probe (`stress-500-reconciliation.json`) | **HTTP 500s on burst**                | **NOT Guaranteed**    |

> **Explicit Capacity Statement:** MeetStack v0.2.0 is **proven and homologated for 100 concurrent active participants** across all 5 modules over a sustained 120-minute nominal event. **500-participant support is NOT declared as guaranteed**, as preliminary 500-way burst probes produced HTTP 500s on uncalibrated `quiz` (`57/501`) and `word-cloud` (`501/501`) payloads.

---

## 2. Nominal Lifecycle & Mixed Workload Per-Module Latencies

From `r5c-smoke-lifecycle.json` (25 VUs), `r5c-nominal-lifecycle.json` (100 VUs), and `run-nominal-2026-12-15T14-45-02-413Z` (100 VUs, 120m soak):

| Module          | 25 VUs p95 (ms) | 100 VUs Lifecycle p95 (ms) | 100 VUs 120m Soak p95 (ms) | 100 VUs 120m Soak p99 (ms) | Errors |
| --------------- | --------------- | -------------------------- | -------------------------- | -------------------------- | ------ |
| `presentations` | `37.99`         | `131.74`                   | `54.76`                    | `97.01`                    | `0%`   |
| `raffle`        | `111.54`        | `14.30`                    | `85.02`                    | `93.55`                    | `0%`   |
| `quiz`          | `156.49`        | `134.71`                   | `20.71`                    | `25.57`                    | `0%`   |
| `word-cloud`    | `31.05`         | `2.52`                     | `29.97`                    | `35.14`                    | `0%`   |
| `mascot-racer`  | `242.99`        | —                          | `100.01`                   | `110.57`                   | `0%`   |

---

## 3. Observed Operational Limits

- **Nominal HTTP Aggregate (100 VUs, 120m):** p50 `31.14ms`, p95 `89.37ms`, p99 `101.01ms`, `0%` error rate.
- **Realtime Broadcast (100 WS clients, 120m):** `100%` delivery (`9,440/9,440`), p95 `109.21ms`, p99 `122.67ms`.
- **Reconnection Storm (100 WS clients, `r5d-realtime.mjs`):** `100/100` reconnected, p95 `190.94ms` (re-audited) / `213.94ms` (baseline).
- **Rate Limiting:** Global `@fastify/rate-limit` `1,200 req/min` (`/health/live` exempt); `CriticalRateLimiter` (`10,000` capacity) enforces per-endpoint protection with `429 + Retry-After`.
