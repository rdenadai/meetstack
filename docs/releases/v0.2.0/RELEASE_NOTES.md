# MeetStack v0.2.0 — Foundation & Hardening (Release Notes)

## Overview

MeetStack `v0.2.0` consolidates the Foundation & Hardening phases (R1–R6), delivering IAM/RBAC authentication, atomic JSON store persistence, Recovery Bundle v2.0.0, realtime and rate-limiting hardening, and reproducible container builds.

## Key Highlights

- **Security & IAM/RBAC**: Cookie-based sessions, CSRF enforcement, `TRUST_PROXY` validation, `CriticalRateLimiter`, and PostgreSQL-backed RBAC (`0009`–`0012`, including role status/version and username/password-change tracking) with last-admin protection.
- **Persistence & Disaster Recovery**: `AtomicJsonStore` (`fsync` + atomic rename) for all 7 durable JSON stores, coordinated Recovery Bundle v2.0.0 (`database/`, `objects/`, `local-state/`, `configuration/`, `metadata/`, `manifest.json`, `checksums.sha256`), and verified `v0.1.2 → v0.2.0` upgrade/rollback.
- **Live Engagement & Local-First**: All 5 homologated modules (Live Presentations, Live Raffle, Live Quiz, Word Cloud, Mascot Racer) validated across 81 E2E tests (Campaigns A & B).
- **Container Security**: Application images (`api` and `web`) scanned with Trivy (**0 HIGH, 0 CRITICAL** on current candidate images), with CycloneDX SBOMs.

## Known Reservations

- **Status:** `GO WITH RESERVATIONS` (pending explicit maintainer sign-off for Reservation R-A).
- **Reservation R-A:** residual upstream base-image risk (`CVE-2026-136270` in `libc6` / `libssl3t64` / `stdlib` of optional `cloudflare/cloudflared:2026.12.0`), pending upstream rebuild and explicit maintainer sign-off at Publication Runbook Step 4.
- **Reservation R-B:** pre-IAM test fixture debt in `apps/api/test/presentation-import.test.ts:309`, deferred to `v0.2.1`.

## Capacity Statement

100 concurrent participants were validated in a mixed workload distributed across the five modules, during 120 effective minutes of steady state, on the reference hardware (44,644 HTTP ops, 0 errors, HTTP p95 89.37 ms, 9,440/9,440 realtime delivery, +15.85% post-warmup API memory growth).

## Known Limitations

- Single-instance API architecture (horizontal API replicas are not supported).
- Backup requires write quiescence across the 7 durable JSON stores.
- No distributed transactions across PostgreSQL, RustFS, and JSON stores.
- External embeds depend on third-party availability; offline mode covers StageView deck cache and timer continuity.
- 500-participant stress probes are not homologated capacity.
