# R5-J — Soak Test Report (120-Minute Nominal)

## 1. Executive Summary

- **Final Nominal Soak Run:** `/tmp/meetstack-r5-evidence/soak/run-nominal-2026-12-15T14-45-02-413Z`
- **Verdict:** **PASS** (`exitCode: 0`, `pass: true`, `interrupted: false`, `aborted: false`)
- **Candidate HEAD:** `d5a9c505238ffadd5ac907e0ac35657b4b540f9e`
- **Target Stack:** `meetstack-r5` (`http://127.0.0.1:3502` / `http://127.0.0.1:3500`)
- **Total Duration:** `2h14m08s` (`8,047s`), including **7,200s (120 min) exact steady state**
- **Active Participants:** `100` distinct participants (`20` per module across all 5 modules)
- **Total Operations:** `44,644` | **Errors:** `0` (`0.000%`, budget `≤ 0.5%`)

---

## 2. Phase Timeline & Heartbeat Verification

Verified directly from `soak-nominal.jsonl` (484 total lines, 472 heartbeats):

| Phase          | Enter (UTC)                | Exit (UTC)                 | Duration           | Status |
| -------------- | -------------------------- | -------------------------- | ------------------ | ------ |
| `warmup`       | `2026-12-15T14:45:04.916Z` | `2026-12-15T14:50:04.917Z` | `300.00s` (5m)     | PASS   |
| `ramp_up`      | `2026-12-15T14:50:04.917Z` | `2026-12-15T14:52:06.883Z` | `121.97s` (2m)     | PASS   |
| `steady_state` | `2026-12-15T14:52:06.883Z` | `2026-12-15T16:52:06.884Z` | `7,200.00s` (120m) | PASS   |
| `ramp_down`    | `2026-12-15T16:52:06.884Z` | `2026-12-15T16:54:08.846Z` | `121.96s` (2m)     | PASS   |
| `cooldown`     | `2026-12-15T16:54:08.846Z` | `2026-12-15T16:59:08.846Z` | `300.00s` (5m)     | PASS   |

---

## 3. HTTP Latency & Error Rate Budgets

All budgets are hard limits (`p50 ≤ 100ms`, `p95 ≤ 300ms`, `p99 ≤ 1000ms`, `errorRate ≤ 0.5%`):

| Scope              | Count      | Errors | Error %    | p50 (ms)  | p95 (ms)  | p99 (ms)   | Budget   |
| ------------------ | ---------- | ------ | ---------- | --------- | --------- | ---------- | -------- |
| **Aggregate HTTP** | **44,644** | **0**  | **0.000%** | **31.14** | **89.37** | **101.01** | **PASS** |
| `presentations`    | 9,212      | 0      | 0.000%     | 31.70     | 54.76     | 97.01      | PASS     |
| `quiz`             | 8,740      | 0      | 0.000%     | 15.28     | 20.71     | 25.57      | PASS     |
| `word-cloud`       | 9,212      | 0      | 0.000%     | 21.66     | 29.97     | 35.14      | PASS     |
| `raffle`           | 8,740      | 0      | 0.000%     | 61.75     | 85.02     | 93.55      | PASS     |
| `mascot-racer`     | 8,740      | 0      | 0.000%     | 81.33     | 100.01    | 110.57     | PASS     |

API container logs (`meetstack-r5-api` since `2026-12-15T14:45:00Z`) confirmed **0 HTTP 5xx** and **0 HTTP 429**.

---

## 4. Realtime, Integrity & Security Verification

- **Realtime Delivery:** `9,440 / 9,440` (`100%`, budget `≥ 95%`), p50 `89.22ms`, p95 `109.21ms` (`≤ 500ms`), p99 `122.67ms` (`≤ 1500ms`), `notesLeaked: false`.
- **Durable Operations Audit:**
  - Word Cloud: `472` confirmed client == `472` persisted server (`0` lost ops)
  - Raffle: `20` registered client == `20` persisted server
  - Quiz: `20` confirmed answers, `quizResultsOk: true`
  - Mascot Racer: `mascotRacerPublicOk: true`
  - All `7/7` durable JSON stores valid with verified SHA256 checksums.
- **Secret Scan:** `0` leaks across scanned artifacts.

---

## 5. Historical Record — Run 1 (Harness-Defect FAIL)

- **Run 1 Directory:** `/tmp/meetstack-r5-evidence/soak/run-nominal-2026-12-15T12-09-18-486Z`
- **Result:** `exitCode: 1`, `pass: false` (`412` errors out of `44,644` ops = `0.923%`).
- **Root Cause:** 100% of errors (`412`) occurred on `POST /api/public/word-cloud-sessions/:id/responses` (`60 × HTTP 201` followed by `412 × HTTP 400`, `0 × HTTP 5xx`, `0 × HTTP 429`). The harness created 1 question with default `maxSubmissionsPerParticipant = 3` (`20 × 3 = 60` valid capacity) and sent `472` submissions.
- **Resolution:** With maintainer authorization, **only** `scripts/r5/run-soak-120m.mjs` was patched (5 questions × 20 max submissions = 2,000 capacity). Zero product code, container images, or performance budgets were altered.
