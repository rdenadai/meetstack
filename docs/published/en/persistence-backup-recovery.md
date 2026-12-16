---
id: persistence-backup-recovery
title: "Persistence, Backup and Recovery"
description: "Guide for data durability, backup strategies and MeetStack recovery procedures."
category: infrastructure
order: 3
locale: en
slug: persistence-backup-recovery
keywords: ["persistence-backup-recovery", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/en/persistence-backup-recovery.md
visibility: public
---

# Persistence, Backup and Recovery

Guide to data durability, Recovery Bundle v2.0.0, and MeetStack restore procedures.

## Durable Data Stores

MeetStack persists state in three layers:

1. **PostgreSQL 16** — IAM/RBAC, CRM, sessions, quizzes, word clouds, module management, settings and audit data through Drizzle ORM migrations.
2. **Object storage (RustFS local or external S3)** — uploaded storage objects.
3. **Local JSON stores** — configuration and feature state mounted at `/app/feature-state/` in the API container (7 files):
   - `features-state.json`
   - `module-settings.json`
   - `settings-state.json`
   - `mascot-racer.json`
   - `quizzes.json`
   - `quiz-sessions.json`
   - `word-clouds.json`

JSON stores use `AtomicJsonStore` (`writeJsonFileAtomic`: same-directory temporary file, `fsyncSync`, atomic `renameSync`, restrictive permissions) and fall back to memory for local development when persistence is not configured.

## Recovery Bundle v2.0.0

The coordinated backup is produced by `scripts/backup.ts` (`make backup`) and contains:

```text
backups/<backupId>/
├── database/meetstack.dump        # pg_dump custom format
├── objects/                       # S3/RustFS objects + index.json with SHA-256
├── local-state/                   # /app/feature-state JSON stores (when API container exists)
├── configuration/effective-config.json
├── metadata/db-summary.json       # tables and applied Drizzle migrations
├── manifest.json                  # formatVersion 2.0.0, version, checksums, source identity
└── checksums.sha256
```

The backup runs sequentially: `pg_dump` transaction first, then S3 listing/download and local-state copy. For strict database/object consistency, stop writes or run in a maintenance window.

### Backup

```bash
# Configure the target stack (variables can be exported or prefixed to make)
COMPOSE_PROJECT=meetstack \
POSTGRES_CONTAINER=meetstack-postgres \
S3_ENDPOINT=http://localhost:9000 \
S3_BUCKET=meetstack \
S3_ACCESS_KEY_ID=<access-key> \
S3_SECRET_ACCESS_KEY=<secret-key> \
CONFIRM_MAIN_STACK=sim \
make backup
```

- The script refuses the main stack (`meetstack-postgres`, project `meetstack`, or API ports `3000/3002` as S3 endpoint) unless `CONFIRM_MAIN_STACK=sim` is set.
- Ensure the host can reach the configured S3 endpoint and has free disk space (`MIN_FREE_KB`, default 1 GiB).
- Optional variables: `BACKUP_DIR` (default `backups/`), `BACKUP_ID`, `API_CONTAINER`, `POSTGRES_USER`, `POSTGRES_DB`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
- The backup does not require a running API container for the database/objects layers; when the API container exists its `/app/feature-state` is included as `local-state/`. Otherwise `manifest.json` records `local-state` in `absentComponents`.

### Verify

```bash
BACKUP_BUNDLE=backups/<backupId> make backup-verify
```

Verification checks `manifest.json` format `2.x`, verifies every file listed in `checksums.sha256`, validates the dump with `pg_restore --list`, and compares live object checksums unless `VERIFY_LIVE_OBJECTS=0` is set.

### Restore

Restore is destructive and requires explicit confirmations:

```bash
BACKUP_BUNDLE=backups/<backupId> \
CONFIRM_LIVE_RESTORE=sim \
ALLOW_TARGET_OVERWRITE=1 \
COMPOSE_PROJECT=meetstack \
POSTGRES_CONTAINER=meetstack-postgres \
S3_ENDPOINT=http://localhost:9000 \
S3_BUCKET=meetstack \
S3_ACCESS_KEY_ID=<access-key> \
S3_SECRET_ACCESS_KEY=<secret-key> \
make restore
```

`scripts/restore.ts` first verifies the bundle, then restores the PostgreSQL dump (`pg_restore --clean --if-exists --no-owner --no-privileges`), re-uploads S3 objects, and copies `local-state/` back to the API state volume (`API_STATE_VOLUME`, default `<project>-api-data`) with ownership/permissions `1001:1001` and `0700`/`0600` by default (`API_STATE_UID`, `API_STATE_GID` override). Validate the restored environment with `make docker-smoke` and application checks.

### Legacy local-state migration

`scripts/migrate-local-state.ts` migrates the 7 store files from a legacy container/directory to the consolidated volume/directory, comparing SHA-256 hashes and supporting conflict detection. It supports Docker mode (`SOURCE_CONTAINER` + `TARGET_STATE_VOLUME`) or directory mode (`LEGACY_STATE_DIR` + `TARGET_STATE_DIR`), optional `DRY_RUN=1` and `MIGRATION_REPORT_PATH`. It refuses the main stack unless `CONFIRM_MAIN_STACK=sim`.

### Legacy restore-test script

`make restore-verify` invokes `scripts/restore-test.ts`, which expects the legacy backup layout under `backups/manifests/*.json` and restores the latest manifest into an isolated PostgreSQL database (`RESTORE_TEST_DB`, default `meetstack_restore_test`). It is not the verifier for Recovery Bundle v2.0.0; use `make backup-verify` for v2 bundles.

## Operational Limits

- Backup and restore require a maintenance window or write quiescence for cross-store consistency.
- The architecture is validated as single-instance API; horizontal API replicas are not supported.
- There are no distributed transactions spanning PostgreSQL, RustFS/S3, and JSON stores.
- Never commit `.env`, `backups/`, or recovery bundles to Git; keep off-site copies under your own retention policy.

```mermaid
flowchart LR
  PG[(PostgreSQL)] --> Dump[pg_dump -Fc]
  S3[(RustFS / S3)] --> Objects[objects/ + index.json]
  JSON[/app/feature-state] --> Local[local-state/]
  Dump --> Bundle[Recovery Bundle v2.0.0]
  Objects --> Bundle
  Local --> Bundle
  Bundle --> Manifest[manifest.json + checksums.sha256]
```
