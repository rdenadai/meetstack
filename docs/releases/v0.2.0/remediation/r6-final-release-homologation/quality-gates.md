# R6-H — Proportional Revalidation & Quality Gates

All quality gates and proportional regressions were executed after the R6 closure edits (`ci-reusable.yml`, `release.yml`, `infra/docker-compose.yml`):

| Gate / Campaign                                                             | Result                                                          | Evidence Log                                                              |
| --------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `pnpm format:check`                                                         | **PASS** (exit 0)                                               | `/tmp/meetstack-r6-evidence/closure/gates/format.log`                     |
| `pnpm lint`                                                                 | **PASS** (exit 0)                                               | `/tmp/meetstack-r6-evidence/closure/gates/lint.log`                       |
| `pnpm typecheck`                                                            | **PASS** (exit 0)                                               | `/tmp/meetstack-r6-evidence/closure/gates/typecheck.log`                  |
| `pnpm test`                                                                 | **PASS** (exit 0)                                               | `/tmp/meetstack-r6-evidence/closure/gates/test.log`                       |
| `make orchestration-test`                                                   | **PASS** (exit 0)                                               | `/tmp/meetstack-r6-evidence/closure/gates/orchestration.log`              |
| `node scripts/validate-docs.mjs`                                            | **PASS** (exit 0)                                               | `/tmp/meetstack-r6-evidence/closure/gates/validate-docs.log`              |
| `node scripts/validate-i18n.mjs`                                            | **PASS** (exit 0)                                               | `/tmp/meetstack-r6-evidence/closure/gates/validate-i18n.log`              |
| `actionlint`                                                                | **PASS** (exit 0, 0 warnings)                                   | `/tmp/meetstack-r6-evidence/closure/gates/actionlint.log`                 |
| Sequential PostgreSQL 16 + RustFS `1.0.7` Suites                            | **PASS** (`5/5` files, `9/9` tests)                             | `/tmp/meetstack-r6-evidence/closure/gates/postgres-rustfs-sequential.log` |
| Isolated E2E Campaign (`scripts/r2-e2e.mjs --clean --test`, `PW_RETRIES=0`) | **PASS** (**81/81** tests, 3.9m)                                | `/tmp/meetstack-r6-evidence/closure/r2-e2e.log`                           |
| R5 120-min Nominal Soak (preserved by equivalence)                          | **PRESERVED PASS** (44,644 ops, 0 errors, 9,440/9,440 realtime) | Build inputs byte-for-byte identical to `45a793f` / R5 runtime            |
