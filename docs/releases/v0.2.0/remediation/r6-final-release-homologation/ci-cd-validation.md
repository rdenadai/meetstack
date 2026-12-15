# R6-G — CI/CD E2E & Workflow Validation (R6-REL-002)

## 1. Workflow Changes Applied (`Nickel-R6-Eng`)

- **`.github/workflows/ci-reusable.yml`:**
  - Fixed `infra-and-containers` to pass `-f infra/docker-compose.yml` explicitly to `docker compose` (`config`, `up`, `logs`, `down`).
  - Added dedicated **`e2e-validation`** job (`needs: [detect-changes, quality-and-tests]`, skipped only when `docs_only == 'true'`) executing the official isolated E2E infrastructure via `node scripts/r2-e2e.mjs --clean --test`:
    - Generates ephemeral `infra/.env.validation` (since `.env.*` is gitignored).
    - Preserves isolated `meetstack-r1` project/ports (`3100`/`3102`), Drizzle migrations, IAM bootstrap (`scripts/r1-auth-smoke.mjs`), CORS/CSRF, `E2E_EXTERNAL_SERVERS=1`, readiness preflight, `PW_WORKERS=1`, **`PW_RETRIES=0`**, JUnit XML (`r2-results.xml`) + campaign logs uploaded as CI artifacts (`if: always()`), and teardown strictly scoped to `--project-name meetstack-r1`.
- **`.github/workflows/release.yml`:**
  - Trigger changed from `push: branches: [main]` to **`push: tags: ["v*.*.*"]`** + `workflow_dispatch`.
  - Opening or merging a PR to `main` **never** auto-publishes a release. Tag pushes validate SemVer format and confirm `GITHUB_SHA` is an ancestor of `origin/main` before running `ci-reusable.yml` and creating the GitHub Release.
- **`.github/workflows/ci.yml` & `.github/workflows/security.yml`:** Reviewed and confirmed consistent with `ci-reusable.yml`.

## 2. Local Validation Executed

- `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:latest`: **PASS** (exit `0`, 0 errors, 0 warnings).
- `pnpm --filter @meetstack/core test test/release-semver.test.ts`: **PASS** (`9/9` tests).
- `PW_WORKERS=1 PW_RETRIES=0 R2_EVIDENCE_DIR=/tmp/meetstack-r6-evidence/closure/r2-e2e node scripts/r2-e2e.mjs --clean --test`: **PASS** (**81/81 Playwright tests passed in 3.9m, 0 retries**, followed by clean isolated teardown of `meetstack-r1`).

> **Remote CI Status:** Remote GitHub Actions execution is **NOT** declared passed yet; it will execute on GitHub only after explicit maintainer authorization to push `release/v0.2.0` and open the PR.
