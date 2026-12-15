# R6-C — Git Hygiene, Untracked Classification & Candidate Identity (R6-REL-004)

- **Branch:** `release/v0.2.0`
- **Preserved History:** All 12 original release commits on `release/v0.2.0` preserved intact; targeted R6 closure commits added cleanly on top without rewriting history.
- **No Destructive Cleanup:** None of the 19 untracked maintainer/local paths were deleted, and `git add -A` was never used.

## 1. Classification of All 19 Untracked Paths

| Path                                  | Classification / Origin                   | Needed for Build? | Disposition                                               | Risk if Accidentally Committed                   |
| ------------------------------------- | ----------------------------------------- | ----------------- | --------------------------------------------------------- | ------------------------------------------------ |
| `.github/agents/`                     | Local agent/skill tooling config          | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `.github/hooks/`                      | Local agent/skill tooling config          | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `.github/skills/`                     | Local agent/skill tooling config          | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `R4_RECOVERY_ACCEPTANCE_REVIEW.md`    | Historical local audit/report draft       | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `RBAC_AUDIT_REPORT.md`                | Historical local audit/report draft       | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `RELATORIO_FINAL.md`                  | Historical local audit/report draft       | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `audit-results-pt.md`                 | Historical local audit/report draft       | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `audit-results.md`                    | Historical local audit/report draft       | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `audit-summary-1b3r2.txt`             | Historical local audit/report draft       | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `baseline-analysis.md`                | Historical local audit/report draft       | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `debug_storage.mjs`                   | Local debug/lock scratch file             | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `memory/`                             | Local agent memory notes                  | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `scripts/benchmark/`                  | Local benchmark/skills tooling            | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `scripts/extract_wrestler_details.py` | Unrelated maintainer local scraper script | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `scripts/extract_wwe_wrestlers.py`    | Unrelated maintainer local scraper script | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `scripts/pintoleiro_scraper.py`       | Unrelated maintainer local scraper script | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `scripts/skills/`                     | Local benchmark/skills tooling            | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `skills-lock.json`                    | Local debug/lock scratch file             | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |
| `test_roles_verify.ts`                | Local debug/lock scratch file             | No                | Preserved untouched on disk (never staged; never deleted) | Pollutes release tree if staged via `git add -A` |

## 2. Build-Input Equivalence Reconciliation (`45a793f` vs. Current `HEAD`)

The RC container images (`meetstack-r6-api:0.2.0-rc` and `meetstack-r6-web:0.2.0-rc`) were built from clean checkout `45a793fc87ff887d4a6e5440ef76861b911121f9`. All commits after `45a793f` modify **only** documentation (`CHANGELOG.md`, `docs/releases/v0.2.0/**`), CI workflows (`.github/workflows/ci-reusable.yml`, `.github/workflows/release.yml`), and upstream infra image tags (`infra/docker-compose.yml`).

| Build Input Path      | Tree/Blob Hash at `45a793f`                | Tree/Blob Hash at `HEAD`                   | Status    |
| --------------------- | ------------------------------------------ | ------------------------------------------ | --------- |
| `apps`                | `43e508d56883a01b494f454905ee2b315135e54d` | `43e508d56883a01b494f454905ee2b315135e54d` | IDENTICAL |
| `packages`            | `83fecbadc268054f2ac89cbd3c6d80b2a391282a` | `83fecbadc268054f2ac89cbd3c6d80b2a391282a` | IDENTICAL |
| `modules`             | `7bf7692fd023d8339dcb73fa32f59bc70ba89335` | `7bf7692fd023d8339dcb73fa32f59bc70ba89335` | IDENTICAL |
| `package.json`        | `824a579a4beaea860600cca06ac7b4b4d37fc43e` | `824a579a4beaea860600cca06ac7b4b4d37fc43e` | IDENTICAL |
| `pnpm-lock.yaml`      | `31dcc5e8b4d97bafe246f56905a43af340ae04e4` | `31dcc5e8b4d97bafe246f56905a43af340ae04e4` | IDENTICAL |
| `pnpm-workspace.yaml` | `3fd95fb0f60196b6229480e0e9063bf4557b741f` | `3fd95fb0f60196b6229480e0e9063bf4557b741f` | IDENTICAL |
| `tsconfig.base.json`  | `001d281a17594dd180cf2b3c43b6b2d112dd00f8` | `001d281a17594dd180cf2b3c43b6b2d112dd00f8` | IDENTICAL |
| `turbo.json`          | `7aef5d8217d24df8ea6acb1c71c23aa3c3ac0095` | `7aef5d8217d24df8ea6acb1c71c23aa3c3ac0095` | IDENTICAL |

Because 100% of application/package/module/lockfile build inputs are byte-for-byte identical, `meetstack-r6-api:0.2.0-rc` (`5db6605fe35d`) and `meetstack-r6-web:0.2.0-rc` (`fc652f68d67b`) have identical runtime build inputs (`apps/`, `packages/`, `modules/`, lockfile) to `HEAD` (only adjacent CI workflows, `infra/docker-compose.yml`, and R6 docs changed since `45a793f`).
