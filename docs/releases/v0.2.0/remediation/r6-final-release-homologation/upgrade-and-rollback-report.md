# R6-F — Upgrade (`v0.1.2 → v0.2.0`) & Controlled Rollback Report

- **Executor:** `Nickel-R6-Eng` (`a39@wal-desktop`) in isolated stack `meetstack-r6-upgrade` (ports `3610`/`3612`, fresh volumes)
- **Evidence:** `/tmp/meetstack-r6-evidence/rerun/upgrade/` and `/tmp/meetstack-r6-evidence/rerun/rollback/`

## Summary

1. **v0.1.2 Baseline**: Checked out `4df5454910de53169a51b0039cecd64daa7b8809`, started `v0.1.2` on `3610`/`3612`, and seeded genuine `v0.1.2` API data (deck + presentation session `H3EAXD`, raffle `982PRE`, quiz, word cloud, RustFS object `rerun/R6-genuine-object.txt`).
2. **Pre-Upgrade Backup & Legacy Migration**: `r6-rerun-pre-upgrade` created and verified (`backup-verify` PASS); `scripts/migrate-local-state.ts` migrated all active JSON stores with identical SHA-256 before removing legacy container.
3. **Upgrade to `v0.2.0` RC**: Applied Drizzle migrations (`0009`–`0010`), started `meetstack-r6-api:0.2.0-rc` + `meetstack-r6-web:0.2.0-rc`, `/health/ready` returned `version: "0.2.0"` with `database/redis/storage: "healthy"`. IAM bootstrap + login (200) succeeded; relational data (1 presentation, 2 decks, 1 raffle), JSON hashes, and RustFS object (`genuine-v012-object`) preserved.
4. **Controlled Rollback**: `scripts/restore.ts` restored `r6-rerun-pre-upgrade`, `backup-verify` PASSED, `v0.1.2` returned healthy with relational data, JSON hashes, and RustFS object intact.
5. **Teardown**: Isolated `meetstack-r6-upgrade` volumes/containers removed; main installation untouched.
