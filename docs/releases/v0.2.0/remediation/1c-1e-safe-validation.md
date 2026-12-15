# 1C-R / 1E-R — Safe validation evidence

Date: 2026-12-14

## Scope

This remediation slice is restricted to existing backup/recovery and benchmark
scripts, their tests, and documentation. It does not start Docker, connect to
PostgreSQL/Redis/S3, run Zep or FreeLLM, execute a benchmark campaign, or touch
the repository's persistent benchmark database.

## Change implemented

`scripts/benchmark/benchmark_runner.py` now accepts optional isolated paths:

```text
MEETSTACK_BENCHMARK_DB
MEETSTACK_BENCHMARK_CHECKPOINTS
MEETSTACK_BENCHMARK_REPORTS
MEETSTACK_BENCHMARK_LOGS
```

The repository defaults remain unchanged. The overrides allow a future
homologation run to direct all benchmark state and generated artifacts to a
temporary or disposable workspace.

Added offline tests:

- `scripts/benchmark/test_benchmark_runner.py`
- existing `apps/api/test/backup-scripts.test.ts`

## Executed safely

| Command                                                                           | Result                  | Evidence                               |
| --------------------------------------------------------------------------------- | ----------------------- | -------------------------------------- |
| `pnpm exec vitest run apps/api/test/backup-scripts.test.ts --no-file-parallelism` | PASS — 1 file, 13 tests | `/tmp/meetstack-1c-backup-test.log`    |
| `python3 -m py_compile scripts/benchmark/benchmark_runner.py`                     | PASS                    | terminal output, exit 0                |
| `python3 scripts/benchmark/benchmark_runner.py --help`                            | PASS                    | `/tmp/meetstack-1e-benchmark-help.log` |
| `python3 -m unittest scripts/benchmark/test_benchmark_runner.py`                  | PASS — 2 tests          | `/tmp/meetstack-1e-offline-test.log`   |

The backup test suite covers missing manifests, missing dumps, checksum
mismatch, active-database restore refusal, and pre-Docker backup validation.
It does not prove a real PostgreSQL restore or object-storage recovery.

## Deliberately not executed

- `scripts/backup.ts`: requires a database and may archive object storage.
- `scripts/backup-verify.ts` full path: invokes `docker exec ... pg_restore`.
- `scripts/restore-test.ts`: creates/drops an isolated PostgreSQL database and
  runs `pg_restore`; it was not run under the stated no-Docker restriction.
- `benchmark_runner.py run`, `validate-runtime`, and `generate-reports`:
  require external services or write operational artifacts.
- SIM-00 through SIM-08: no campaign result is claimed.

Therefore this evidence improves offline safety and testability, but does not
close the 1C-R requirements for real backup/restore/RPO/RTO or the 1E-R
requirements for infrastructure-backed performance, 100/250/500 participant
loads, prolonged runs, LAN/offline operation, reconnect, or failure injection.

## Safe next command

The new offline test can be run with:

```bash
python3 -m unittest scripts/benchmark/test_benchmark_runner.py
```

An infrastructure-backed restore or benchmark remains a separate controlled
homologation activity and must use disposable resources and explicit evidence.
