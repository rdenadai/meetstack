---
id: upgrade-rollback-troubleshooting
title: "Upgrade and Rollback — v0.1.2 → v0.2.0"
description: "Upgrade, rollback and troubleshooting guide for MeetStack v0.2.0."
category: infrastructure
order: 4
locale: en
slug: upgrade-rollback-troubleshooting
keywords: ["upgrade-rollback-troubleshooting", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/en/upgrade-rollback-troubleshooting.md
visibility: public
---

# Upgrade and Rollback — v0.1.2 → v0.2.0

Upgrade, rollback, and troubleshooting guidance for MeetStack `v0.2.0` (homologated candidate, publication pending).

## Upgrade from v0.1.2 to v0.2.0

Plan a maintenance window. The validated upgrade path uses a pre-upgrade Recovery Bundle v2.0.0.

### Step 1: Pre-upgrade Backup

Quiesce writes (stop the API or pause traffic), create a bundle for the target stack, and verify it:

```bash
COMPOSE_PROJECT=meetstack POSTGRES_CONTAINER=meetstack-postgres \
S3_ENDPOINT=http://localhost:9000 S3_BUCKET=meetstack \
S3_ACCESS_KEY_ID=<access-key> S3_SECRET_ACCESS_KEY=<secret-key> \
CONFIRM_MAIN_STACK=sim make backup

BACKUP_BUNDLE=backups/<backupId> make backup-verify
```

See [Persistence, Backup and Recovery](?doc=persistence-backup-recovery) for variables and safety rules.

### Step 2: Migrate Legacy Local State

If the older installation stored JSON state outside the `meetstack_api_data` volume, migrate it with `scripts/migrate-local-state.ts` using either Docker mode (`SOURCE_CONTAINER`, `TARGET_STATE_VOLUME`) or directory mode (`LEGACY_STATE_DIR`, `TARGET_STATE_DIR`). Use `DRY_RUN=1` first and keep `CONFIRM_MAIN_STACK=sim` only for the confirmed main stack.

### Step 3: Update Images and Restart

```bash
make docker-down            # stop containers preserving volumes
# deploy v0.2.0 images / rebuild from the v0.2.0 candidate
make docker-up
```

### Step 4: Apply Database Migrations

Apply Drizzle migrations through the official mechanism with the target `DATABASE_URL`:

```bash
make db-migrate             # pnpm --filter @meetstack/core db:migrate
```

Migrations introduced in the v0.2.0 line:

| Migration                                    | Description                                                                             |
| :------------------------------------------- | :-------------------------------------------------------------------------------------- |
| `0009_iam_identity.sql`                      | `users`, `auth_sessions`, `password_reset_tokens`, `iam_audit_logs`, `system_bootstrap` |
| `0010_rbac_permissions.sql`                  | `roles`, `permissions`, `role_permissions`, `user_roles` and system seeds               |
| `0011_rbac_role_status_version.sql`          | Role `status`, `version`, `icon`, `color` and constraints                               |
| `0012_iam_username_and_password_changed.sql` | `username`, `username_normalized`, `password_changed_at` and username backfill          |

Existing `users.role` values are backfilled to RBAC roles without granting admin to non-admin users. If upgrading from a pre-IAM instance, complete the Initial Setup Wizard or configure `MEETSTACK_BOOTSTRAP_TOKEN` and bootstrap first administrator.

### Step 5: Post-upgrade Verification

```bash
make infra-status
make docker-smoke
```

Verify:

- Web at `http://localhost:3000` and API health at `http://localhost:3002/health` (default ports)
- Login with existing IAM users or initial setup wizard
- Live Presentations stage/remote, QR join, quiz, raffle, word cloud, and mascot racer smoke checks
- Feature flags and module availability in Settings / Module Manager
- Backup bundle verified and stored off-host

## Rollback to v0.1.2

Rollback requires the pre-upgrade backup and the previous images. Migrations are additive, but this release has no automatic down-migration mechanism; restore the pre-upgrade bundle instead of reversing SQL manually.

1. Stop API writes and restore the verified bundle:

   ```bash
   BACKUP_BUNDLE=backups/<preUpgradeBackupId> \
   CONFIRM_LIVE_RESTORE=sim ALLOW_TARGET_OVERWRITE=1 \
   COMPOSE_PROJECT=meetstack POSTGRES_CONTAINER=meetstack-postgres \
   S3_ENDPOINT=http://localhost:9000 S3_BUCKET=meetstack \
   S3_ACCESS_KEY_ID=<access-key> S3_SECRET_ACCESS_KEY=<secret-key> \
   make restore
   ```

2. Deploy the `v0.1.2` application images / checkout and restart with `make docker-down && make docker-up`.
3. Verify with `make infra-status` and `make docker-smoke`.

## Troubleshooting

### Containers Do Not Start

- Check the environment file exists at `infra/.env` (`cp infra/.env.example infra/.env`).
- Check conflicts on `WEB_PORT` (default 3000), `API_PORT` (default 3002), and `TUNNEL_METRICS_PORT` (default 2000): `ss -tlnp | grep -E "3000|3002|2000|5432|6379|9000"`.
- Review logs with `make docker-logs` or `docker compose logs <service>`.
- Never run `make docker-clean-volumes` unless you intentionally want to destroy persistent volumes.

### PostgreSQL Connection Errors

In the base Compose stack PostgreSQL is internal to the `meetstack-network`; it is not published on a host port. Test inside the container:

```bash
docker exec meetstack-postgres psql -U meetstack -d meetstack -c "\dt"
```

Check `DATABASE_URL` and `DATABASE_MODE` in `infra/.env`; external modes require a reachable URL and valid credentials.

### Storage/S3 Errors

- Confirm `STORAGE_MODE` (`off`, `local`, `external`) and `S3_*` variables.
- For local RustFS, verify the container is healthy and reachable from the API container.
- For external storage, use HTTPS endpoints and valid credentials.
- Run `make storage-smoke` when the configured environment can reach the storage endpoint.

### Authentication or RBAC Problems

- Confirm the initial bootstrap was completed (`GET /api/auth/bootstrap/status`).
- If `MEETSTACK_BOOTSTRAP_TOKEN` is configured, the wizard requires that token.
- Administrators can revoke sessions and reset users in the Admin Center; for host-local recovery run `pnpm admin:recover --email <email>` with `DATABASE_URL` set and use the printed reset token with `POST /api/auth/reset-password`.
- Verify the browser sends the CSRF token header on private mutations and that `CORS_ORIGIN`/`PUBLIC_URL` match the access URL.

### Live Features Not Appearing

- Check the module availability in Settings → Module Manager / Feature Flags (for example CRM is Beta and disabled by default).
- Confirm the API has no pending migrations (`make db-migrate`).
- Clear stale browser session/cache, then reload and check API `/health`.

## Post-Upgrade Checklist

- [ ] Pre-upgrade backup verified (`make backup-verify`)
- [ ] Migrations `0009`–`0012` applied
- [ ] Initial administrator bootstrap completed or existing login validated
- [ ] `make infra-status` — containers healthy
- [ ] `make docker-smoke` — API/Web health checks passing
- [ ] Live modules and Module Manager/Feature Flags checked
- [ ] Backup stored off-host
