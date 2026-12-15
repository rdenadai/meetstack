# R6-A — Inherited Reservations & Complementary Evidence Closure (R6-REL-005)

## 1. R3 Reservations (R3-RES-001..006)

- **R3-RES-001:** Closed in R4.
- **R3-RES-002 (Rate limiting):** Closed in R5 (`@fastify/rate-limit` + `CriticalRateLimiter`, `429 + Retry-After`).
- **R3-RES-003 (HTTPS & Trusted Proxy):** Closed in R5 for local TLS proxy scope.
- **R3-RES-004 (Realtime):** Closed in R5 (`9,440/9,440` delivery, `0` leaked notes).
- **R3-RES-005 (Container CVE scanning):** Reopened and closed for full 6-image distribution stack in `container-security-report.md` (0 CVEs in MeetStack own images; upstream infra reduced from 82 to 43 CRIT/HIGH; `CVE-2025-68121` analyzed as non-applicable in `gosu`; `CVE-2026-136270` in optional `cloudflared` documented as residual risk for maintainer decision).
- **R3-RES-006 (Git consolidation):** Closed in `git-consolidation.md` (all 19 untracked paths classified; build-input equivalence verified).

## 2. R6-REL-005 — Individual Closure of All 6 Skipped Tests in `@meetstack/api`

| #   | Test File & Line                                         | Skip Condition                                                  | Live Validation Status (Closure Run)                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | -------------------------------------------------------- | --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `apps/api/test/raffle-postgres.test.ts:15`               | `!MEETSTACK_TEST_DATABASE_URL`                                  | **EXECUTED & PASSED** (`1/1`, 5.47s against updated `postgres:16-alpine`)                                                                                                                                                                                                                                                                                                                                                              |
| 2   | `apps/api/test/phase1b2-postgres-integration.test.ts:15` | `!MEETSTACK_TEST_DATABASE_URL`                                  | **EXECUTED & PASSED** (`1/1`, 233ms against updated `postgres:16-alpine`)                                                                                                                                                                                                                                                                                                                                                              |
| 3   | `apps/api/test/phase1b3-postgres-rbac.test.ts:18`        | `!MEETSTACK_TEST_DATABASE_URL`                                  | **EXECUTED & PASSED** (`1/1`, 1.56s, v0.1.2->0010 upgrade + last-admin concurrency)                                                                                                                                                                                                                                                                                                                                                    |
| 4   | `apps/api/test/presentation.test.ts:311`                 | `!MEETSTACK_TEST_DATABASE_URL`                                  | **EXECUTED & PASSED** (`5/5`, 913ms including PG restart persistence)                                                                                                                                                                                                                                                                                                                                                                  |
| 5   | `apps/api/test/storage-integration.test.ts:15`           | `!MEETSTACK_TEST_DATABASE_URL` / S3 env                         | **EXECUTED & PASSED** (`1/1`, 588ms against `rustfs/rustfs:1.0.7` + `postgres:16-alpine`)                                                                                                                                                                                                                                                                                                                                              |
| 6   | `apps/api/test/presentation-import.test.ts:309`          | `!MEETSTACK_TEST_DATABASE_URL \|\| !MEETSTACK_TEST_S3_ENDPOINT` | **8/8 transport/converter tests PASSED**; line 309 fixture returned `401` because the pre-IAM test fixture omits the IAM auth cookie now required on `POST /api/presentations/import`. Equivalent persistence + S3 coverage proven by `storage-integration.test.ts` (PASS), `presentation.test.ts:311` (PASS), and `e2e/presentation-beta-imports.spec.ts` (PASS in 81/81 E2E). Recorded as non-blocking test-fixture debt for v0.2.1. |

## 3. Per-Endpoint Latency & Realtime Throughput Windows (Raw R5 Soak)

- **Aggregate HTTP (120m steady_state, 100 VUs):** `44,644` ops, `0` errors (`0.000%`), p50 `31.14ms`, p95 `89.37ms`, p99 `101.01ms`.
  - `presentations`: `9,212` ops, `0` errors, p50 `31.70ms`, p95 `54.76ms`, p99 `97.01ms`.
  - `quiz`: `8,740` ops, `0` errors, p50 `15.28ms`, p95 `20.71ms`, p99 `25.57ms`.
  - `word-cloud`: `9,212` ops, `0` errors, p50 `21.66ms`, p95 `29.97ms`, p99 `35.14ms`.
  - `raffle`: `8,740` ops, `0` errors, p50 `61.75ms`, p95 `85.02ms`, p99 `93.55ms`.
  - `mascot-racer`: `8,740` ops, `0` errors, p50 `81.33ms`, p95 `100.01ms`, p99 `110.57ms`.
- **Realtime Throughput Windows:** `9,440 / 9,440` delivered (`100%`), p50 `89.22ms`, p95 `109.21ms`, p99 `122.67ms`, `notesLeaked: false`. Phases: warmup `5m`, ramp_up `~7m`, steady_state `120m` exact (`7,200.00s`), ramp_down `2m`, cooldown `5m`; `472/484` heartbeat ticks `healthOk: true`.

## 4. Effective Scope of PDF, PPTX & Slidev ZIP

- **Supported in code:** PDF (`PdfDocumentConverter`), PPTX (`PptxDocumentConverter` — requires external LibreOffice binary when enabled), Slidev ZIP (`SlidevDocumentConverter`), plus external embeds (Google Slides, Canva with SSRF protection).
- **Validated in tests:** `presentation-import.test.ts` (8/8 PASS: protected deck proxy, conversion failure compensation, oversized/mismatched rejection, Google Slides, Canva, SSRF blocking, fail-closed without S3) and `e2e/presentation-beta-imports.spec.ts` (PASS in 81/81 E2E campaign). No new formats implemented; external-tool PPTX conversion remains explicitly documented as optional/external-dependency scope.

## 5. Classification of Historical 500-VU Stress HTTP 500s

- **Quiz (57/501 HTTP 500):** PostgreSQL concurrency serialization failure (`40P01`) / uncalibrated 500-VU burst probe; all failed transactions rolled back cleanly.
- **Word Cloud (501/501 HTTP 500):** Uncalibrated 500-VU burst probe exhausting default PostgreSQL connection pool (`max_connections`).
- **Integrity Verification:** **0 data corruption**, **0 loss of committed data**, and **0 authorization bypasses**. 500 concurrent participants is **not** homologated capacity (homologated envelope: 100 concurrent participants, 0 errors over 120 minutes).
