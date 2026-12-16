---
id: release-notes-v0.2.0
title: "Release Notes — v0.2.0"
description: "Release notes for v0.2.0 — Foundation & Hardening (GO WITH RESERVATIONS)."
category: whats-new
order: 1
locale: en
slug: release-notes-v0.2.0
keywords: ["release-notes-v0.2.0", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-15
sourcePath: docs/published/en/release-notes-v0.2.0.md
visibility: public
---

# Release Notes — v0.2.0

- **Version:** `v0.2.0`
- **Release Name:** Foundation & Hardening
- **Date:** 15 December 2026
- **Publication Status:** Not yet published (Homologated candidate with **GO WITH RESERVATIONS** verdict)

## Summary of Changes

Version `v0.2.0` consolidates structural hardening, container security, durable disk persistence, E2E infrastructure recovery, and operational homologation of MeetStack Event OS for single-process operation in local modes (`local-db`, `local-redis`, `local-storage`).

## Highlights

- **Container isolation and security:** multi-stage builds, non-root users, restricted capabilities, seccomp profiles, and 0 CVEs in first-party images (`api` and `web`).
- **Full E2E recovery:** R2 campaign passed **81/81 Playwright tests** (`PW_RETRIES=0`) and 8/8 official quality gates.
- **Recovery Bundle v2.0.0:** coordinated backup and restore (PostgreSQL, RustFS, and 7 local JSON stores under `/app/feature-state`) with atomic writes and `fsync`.
- **Operational resilience (R5):** 120-minute nominal soak test with 100 participants across 5 modules (**44,644 operations, 0 errors**).

## Changes by Track (R1–R6)

### R1: Isolated Infrastructure

- Isolated validation environment prefixed `meetstack-r1-` on dedicated ports (`3100/3102`, `55432`, `56379`, `59000/59001`), keeping the main installation untouched.
- Multi-stage builds, non-root users, `cap_drop: ALL` (with `NET_BIND_SERVICE`), read-only filesystems where applicable, seccomp profiles, healthchecks, and CPU/memory limits.

### R2: E2E Infrastructure Recovery

- R2 orchestration with persistent and clean modes (`make r2-up`, `r2-up-clean`, `r2-smoke`, `r2-test`, `r2-test-clean`, `r2-down`).
- Explicit Compose healthcheck wait before running migrations and starting the API.
- External-server Playwright execution against `3100/3102` passing **81/81** across Campaigns A and B (`PW_RETRIES=0`).

### R3: Security Validation & Hardening

- **R3-SEC-001:** removed raw `x-forwarded-proto` trust in `isHttpsRequest`; relies exclusively on Fastify `request.protocol` and `PUBLIC_URL`.
- **R3-SEC-002:** HSTS emitted only on HTTPS requests, preserving Local-First HTTP operation on LAN.
- **R3-SEC-003:** `CORS_ORIGIN=true` blocked when `NODE_ENV === "production"` in both API and realtime layers.
- **R3-SEC-004:** synthetic validation secrets isolated strictly to `infra/docker-compose.validation.yml`.

### R4: Persistence, Backup & Recovery

- **Recovery Bundle v2.0.0:** parameterized `scripts/backup.ts` and `scripts/restore.ts` with main-stack safety locks and dynamic version reading from root `package.json`.
- **Consolidated local stores:** all 7 JSON stores (`MEETSTACK_*_STORE`) mapped to `/app/feature-state/*.json` with `0700`/`0600` permissions (`1001:1001`) and idempotent migration (`scripts/migrate-local-state.ts`).
- **Atomic writes:** `writeJsonFileAtomic` helper using same-directory temp files, `fsyncSync`, `renameSync`, and in-memory rollback on disk failure.

### R5: Operational Resilience & Performance

- 120-minute nominal soak test with 100 participants across Live Quiz, Word Cloud, Live Raffle, Mascot Racer, and Core (sessions): **44,644 operations, 0 errors**.
- All latency budgets met: `p50 <= 100ms`, `p95 <= 300ms`, `p99 <= 1000ms`, `errorRate <= 0.5%`.

### R6: Final Release Homologation

- **R6-REL-001:** 0 CVEs and 0 secrets in first-party images; full 6-image stack reduced from 82 to 43 CRIT/HIGH; 12 SBOMs (CycloneDX + SPDX) and `SHA256SUMS.txt` verified (`13/13 PASS`).
- **R6-REL-002:** reusable CI workflow and `e2e-validation` job validated locally with `actionlint` (exit 0) and **81/81 PASS**.
- **R6-REL-003:** isolated clean installation (`meetstack-r6-clean`) verified across all real routes and PostgreSQL/RustFS integration (`9/9` tests).
- **R6-REL-004 / R6-REL-005 / R6-REL-006:** Git hygiene consolidated, 5 of 6 conditional tests executed live with pass, and publication runbook prepared (not executed).

## Security

- `CVE-2025-68121` (`postgres:16-alpine` / `gosu`): proven non-applicable at runtime (privilege drop + `execve` only, no `crypto/tls` usage).
- `cloudflared` optional tunnel metrics port `2000` documented with production restriction guidance to loopback/trusted networks.
- IAM/RBAC migrations `0009_iam_identity.sql`, `0010_rbac_permissions.sql`, `0011_rbac_role_status_version.sql`, and `0012_iam_username_and_password_changed.sql` and `meetstack_session` cookies (`HttpOnly`, `SameSite=Lax`, `Secure` for `__Host-`) applied.

## Compatibility

- Validated in **single-process** operation with local modes (`local-db`, `local-redis`, `local-storage`).
- External modes (`DATABASE_MODE=external`, `REDIS_MODE=external`, `STORAGE_MODE=external`) require manual configuration and additional validation in the target environment.

## Upgrade & Rollback

- `v0.1.2 -> v0.2.0` upgrade path and controlled rollback validated in isolated R6 environment using Recovery Bundle v2.0.0.
- See [Upgrade, Rollback & Troubleshooting](?doc=upgrade-rollback-troubleshooting) and [Backup & Recovery](?doc=persistence-backup-recovery) before upgrading existing environments.

## Known Limitations & Reservations

> [!IMPORTANT]
> **Official Verdict: GO WITH RESERVATIONS (Not yet published)**
>
> - **Reservation R-A:** residual upstream base-image risk (`CVE-2026-136270` in `libc6` of optional `cloudflare/cloudflared:2026.12.0`), pending upstream Debian rebuild and explicit maintainer sign-off at Publication Runbook Step 4.
> - **Reservation R-B:** pre-IAM test fixture debt in `apps/api/test/presentation-import.test.ts:309`, deferred to `v0.2.1`.
> - **Capacity:** the **500-participant (500-VU)** stress test has NOT been homologated; do not declare guaranteed 500-participant capacity. See [Capacity & Limitations](?doc=capacity-and-limitations).
> - **Remote CI:** remote GitHub Actions validation (`ci.yml` and `security.yml`) executed against PR `#33` on `release/v0.2.0`.
