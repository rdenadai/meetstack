# R2 — E2E Infrastructure Recovery

Status: **GO** (R2 Final Regression Recovery homologated: Campaign A 81/81, Campaign B 81/81, Quality Gates 8/8).

Implemented and verified:

- R2 orchestration script with persistent and clean modes.
- Explicit Compose healthcheck wait before migrations.
- Official migrations before API startup.
- Synthetic bootstrap/login/identity/logout validation.
- Localhost-only validation ports.
- Correct Compose `!override` port replacement.
- External-server Playwright execution against Web 3100/API 3102.
- `make r2-up`, `r2-up-clean`, `r2-smoke`, `r2-test`, `r2-test-clean`, and `r2-down`.
- Diagnostic Playwright controls via `PW_REPORTER` and `PW_TEST_TIMEOUT`.

Observed results:

- R2 clean startup, build, healthchecks, migrations, and bootstrap completed successfully after fixing readiness ordering.
- Smoke plus navigation: **7 passed**.
- Full suite campaign was started against the isolated candidate but produced no test results after approximately 90 seconds and was interrupted; no pass/fail count is claimed.
- Core/Shell group (`minimal-header-and-settings`, `navigation`, `i18n-and-sidebar`, `catalog-redesign`): **23 passed**.
- The mobile timeout was classified as `OUTDATED_CONTRACT`: the anonymous test expected an admin-only navigation item. It now follows the public Settings overview path and passes independently.
- Module results and confirmed findings are recorded in [module-homologation.md](module-homologation.md).

The existing `meetstack` installation was not modified. The full R2 acceptance gate is therefore not met yet.

## R2-E continuation — authenticated Raffle recovery

The isolated R2 reproduction identified the first blocked operation in the
authenticated host flow: after login, the sidebar confirmed the session via
`GET /api/me`, while the canonical backend contract is `GET /api/auth/me`.
The modal therefore remained open and the fixture timed out before reaching
the Control Room. A second fixture issue caused an already-open login modal to
be clicked again. Finally, host-session recovery restored the session but not
the Raffle live mode, and the draw indicator depended only on a later socket
snapshot.

Applied corrections:

- `Sidebar` now consumes `/api/auth/me` and maps the existing `{ user }` envelope.
- Capabilities requests explicitly include the cookie session.
- The shared login fixture is idempotent when the modal is already open.
- Raffle restores Live Control Room mode for a stored host session.
- A confirmed draw immediately updates the local drawing state while socket
  reconciliation remains authoritative.

Evidence: against the existing isolated R2 services (web `3100`, API `3102`),
the two previously failing authenticated Raffle tests passed independently,
and the complete `e2e/raffle-flow.spec.ts` passed **4/4** with one worker and
zero retries. No cookie values, credentials, or tokens were recorded.

## R2-E final closure status

The independent static gates were reexecuted: format, typecheck, unit tests,
build, high/moderate dependency audits, orchestration tests, and lint all
completed successfully. Lint reported warnings only (45 existing
`no-explicit-any` warnings, zero errors).

The Mascot Racer/Presentations E2E group is not yet homologated. Mascot Racer
reproduced failures in the stage winners flow and direct API assertions; the
direct `page.request` calls bypass the in-memory `context.route` fixture and
hit the Docker API, so they receive a different session/state. Presentations
Beta also has a selector ambiguity for `Slidev` and a first-test readiness
failure. No assertions were removed and no timeout was increased.

R2 remains **NO-GO / IN PROGRESS** pending fixture/request-context alignment,
the remaining Universal Presentations run, and campaigns A/B.

The fixture/request-context alignment is now implemented and documented in
[e2e-architecture-decision.md](e2e-architecture-decision.md). Mascot Racer
v32, v32.1 and v3.4 pass; v3.1 still has a stage-winners/Socket.IO failure
when run in the complete group. Presentations Beta is **2/2** and Universal
Presentations is **3/3**. Final regression, campaigns A/B and independent
homologation remain pending until that v3.1 integration path is resolved.

## R2-E final acceptance attempt — 2026-12-14

The Mascot Racer recovery is now validated end to end: v3.1, v3.2.1 and
v3.4 pass against the rebuilt isolated runtime, including authenticated
renderer coverage. The adapter now forwards only the raffle domain payload
(`roundNumber` and `count`), and transition locking prevents duplicate draws.

The complete `make r2-test` campaign rebuilt the module/API/Web artifacts,
recreated the validation services, passed the auth smoke, and then failed in
the broader Playwright suite. The failures are in non-Mascot flows (anonymous
settings/quiz/module/presentation journeys timing out or expecting
authenticated UI), so the mandatory full-suite gate remains unmet. No GO
decision is claimed; R2 remains **NO-GO / IN PROGRESS** pending repair and
rerun of those acceptance tests, followed by clean Campaign A, Campaign B,
and independent acceptance.

## R2 execution completion attempt — 2026-12-14

The confirmed `5174`/`3100` divergence is a runner/configuration issue: the
default Playwright configuration uses `5174`, while the official R2 runner
passes Web `3100`, API `3102`, and `E2E_EXTERNAL_SERVERS=1`. CI external runs
without explicit ports now fail before Playwright starts.

The runner now records campaign metadata, preflight checks, infrastructure-loss
events, Playwright PID/exit status, and a JUnit report. The effective preflight
passed against Web/API `3100/3102`; PostgreSQL, Redis, and RustFS were healthy.

The Settings regression was reproduced and corrected: `quiz` and `word_cloud`
were incorrectly mapped to the generic `interactions` feature key. The isolated
Settings test passed **5/5** after mapping them to their canonical feature keys.

Independent gates passed: lint (0 errors, 45 warnings), format check,
typecheck, unit/integration tests, build, high/moderate dependency audits, and
orchestration tests.

The full Campaign A attempt used a detached process and reached the R2
preflight, but the execution environment terminated Playwright with `SIGTERM`
before a suite result was produced. Evidence is preserved under
`/tmp/meetstack-r2-campaign-a-setsid-20261214/`; no full-suite pass/fail count
is claimed. Campaign A, Campaign B, persistent idempotency, complete real
integration coverage, and final independent acceptance remain pending.

## R2 execution engineering recovery — runner/configuration patch

The runner now launches Playwright in a detached process group, forwards runner
signals to that group, records runner signals separately, serializes health
monitor checks, and writes campaign JUnit output to the campaign evidence
directory. `PW_WORKERS` is validated as a positive integer (default `1`), and
`PW_RETRIES` remains explicitly configurable (R2 defaults to `0`). The same
effective values are recorded in `campaign.json`, `effective-config.json`, and
preflight events. Native Playwright selection is available through
`PW_GREP` and `PW_GREP_INVERT`.

## R2 Native Test Classification & Real Integration Implementation — 2026-12-14

Status: **NO-GO** (all 8 `@real-integration` tests pass across Core/IAM and all 5 Live Engagement modules, but Campaigns A & B still show 19 and 21 failures in existing `@mocked-functional` and `phase1b1-security.spec.ts` tests).

### Candidate Hashes

- `HEAD`: `d5a9c505238ffadd5ac907e0ac35657b4b540f9e`
- `git diff` SHA256: `50c5240cc7c1d0a3655010b42955d360bfe4434ee28e6726fd75e130f1d00885`

### Classification Matrix (Playwright `--list`)

| Category                                   | Before | After | Campaign A Passed | Campaign A Failed |
| ------------------------------------------ | -----: | ----: | ----------------: | ----------------: |
| MOCKED_FUNCTIONAL (`@mocked-functional`)   |     48 |    46 |                29 |                17 |
| LOCAL_APPLICATION (`@local-application`)   |     25 |    27 |                25 |                 2 |
| REAL_INTEGRATION_E2E (`@real-integration`) |      0 |     8 |                 8 |                 0 |
| Total único                                |     73 |    81 |                62 |                19 |

- Unclassified tests: **0**
- Conflicting tags: **0**
- Reconciliation: `e2e/mascot-racer-v3-renderer.spec.ts` (1 test) was previously labeled `REAL_INTEGRATION_E2E` in `e2e-architecture-decision.md`, but defaults to `localhost:3101`, stubs `HTMLCanvasElement.prototype.getContext` for Canvas 2D fallback, and lacks Docker preflight/cleanup/authoritative-result proof; it is now classified `@local-application`.

### Added Real Integration Coverage (`e2e/real-integration/`)

- `e2e/helpers/real-integration.ts`: shared Docker `3100/3102` preflight (`assertRealInfrastructureReady`), official IAM session & role helpers (`ensureAdminSession`, `createRoleSession` with cross-worker `/tmp/meetstack-r2-session-cache.json` to respect `10/900s` login rate limits), LIFO cleanup registry, and `attachRealtimeProbe` (WebSocket frames + HTTP polling).
- `e2e/real-integration/core-iam.real.spec.ts` (3 tests): idempotent bootstrap, login/identity/logout, capabilities, workspace boundaries (403), viewer RBAC (403), CSRF/Origin enforcement (403), forged legacy headers rejected (401).
- `e2e/real-integration/live-presentations.real.spec.ts` (1 test): synthetic PDF upload to real storage, session launch, Remote Control + Stage View sync.
- `e2e/real-integration/live-raffle.real.spec.ts` (1 test): real generated code, 2 public participants, Socket.IO `raffle:winners` delivery, `/history` & Stage View match.
- `e2e/real-integration/live-quiz.real.spec.ts` (1 test): quiz creation, question config, publish, 2 public participants + Stage View, finish & leaderboard.
- `e2e/real-integration/word-cloud.real.spec.ts` (1 test): activity creation, publish, open session, 2 public participants submitting `"  Resilience  "` and `"resilience"`, Stage View `Resilience (2)` aggregation, finish.
- `e2e/real-integration/mascot-racer.real.spec.ts` (1 test): race creation, launch, 2 ready participants, close registration, start race, canvas + `mascot-racer-stage-winners` + `racer-results`.

### Verification Evidence

- **Runner regression (`scripts/r2-e2e.mjs --test`, `PW_GREP="@real-integration"`, `/tmp/meetstack-r2-runner-check`)**: **8 passed (52.3s)**, `code=0`, `signal=null`, `runnerSignal=null`, JUnit XML written.
- **Persistent idempotency (2nd consecutive `@real-integration` run without `--clean`)**: **8 passed (51.7s)**.
- **Quality gates**: `pnpm typecheck` (20/20), `pnpm format:check`, `pnpm lint` (0 errors, 45 existing warnings), `pnpm test`, `pnpm build` (11/11), `pnpm audit --prod --audit-level=high` (0 vulnerabilities), `pnpm audit --prod --audit-level=moderate` (0 vulnerabilities), `make orchestration-test` (38/38).
- **Campaign A (`PW_WORKERS=1 PW_RETRIES=0 --clean --test`, `/tmp/meetstack-r2-campaign-a-final`)**: **62 passed, 19 failed** (7.1m), zero `SIGTERM`.
- **Campaign B (`PW_WORKERS=2 PW_RETRIES=0 --clean --test`, `/tmp/meetstack-r2-campaign-b-final`)**: **60 passed, 21 failed** (4.1m), zero `SIGTERM`.

### Reproducible Local Commands

```bash
# List by native tag
E2E_EXTERNAL_SERVERS=1 E2E_WEB_PORT=3100 E2E_API_PORT=3102 PW_GREP="@real-integration" pnpm exec playwright test --list
# Run real-integration suite via R2 runner
PW_GREP="@real-integration" PW_WORKERS=1 PW_RETRIES=0 R2_EVIDENCE_DIR=/tmp/meetstack-r2-runner-check node scripts/r2-e2e.mjs --test
```

## R2 Final Regression Recovery — Homologação Final (GO)

### 1. Reconciliação A/B (Baseline -> Recuperado)

- **Baseline**: Campanha A (`PW_WORKERS=1`) 62/81 PASS, 19 FAIL; Campanha B (`PW_WORKERS=2`) 60/81 PASS, 21 FAIL -> **21 casos distintos reprovados** (19 comuns, 0 exclusivos A, 2 exclusivos B) em 8 arquivos spec.
- **Causas raiz confirmadas e corrigidas**:
  1. **Regressões reais da aplicação**:
     - `packages/core/src/settings/settings-registry.ts`: `user.theme` possuía `category: "accessibility"` em vez de `"appearance"`.
     - `apps/web/src/App.tsx`: `/settings/workspace` casava `"workspace"` antes de `"settings"`, redirecionando para `"catalog"` no reload.
  2. **Ciclo de vida Fastify sob `PW_WORKERS=2`**:
     - `e2e/module-management-v1.spec.ts`, `e2e/settings-experience-v2.spec.ts`, `e2e/layer1-integrated-simulation.spec.ts`: `buildServer()` movido para `test.beforeAll`.
  3. **Encaminhamento de cookies e autenticação IAM em `@mocked-functional`**:
     - `e2e/settings-experience-v2.spec.ts` e `e2e/layer1-integrated-simulation.spec.ts`: `req.allHeaders()` + sessão autenticada.
     - `e2e/live-presentations-redesign.spec.ts` e `e2e/presentation-flow.spec.ts`: autenticação de rotas Studio, mocks `/api/sessions/PRES01` + `/api/presentations/PRES01/*`, seletores/copy atuais.
  4. **`e2e/presentation-beta-imports.spec.ts`**, **`e2e/phase1b1-security.spec.ts`**, **`e2e/raffle-flow.spec.ts`**:
     - `presentation-beta-imports`: persistência `PATCH /api/settings/preferences` + `localStorage`.
     - `phase1b1-security`: bootstrap idempotente (`201`/`409`) com fallback de login + `Origin`/`x-csrf-token`; seletor de `WorkspaceHome`.
     - `raffle-flow`: `mode: "serial"`, estado `pendingDraw` dinâmico e latência controlada no mock de `draw`.
  5. **Cache IAM (`e2e/helpers/real-integration.ts` e `scripts/r2-e2e.mjs`)**:
     - Escopo por campanha (`R2_SESSION_CACHE_DIR` / `R2_EVIDENCE_DIR/session-cache`), diretório `0700`, arquivos atômicos por role (`0600`), limpeza em `--clean`, invalidação em 401/logout, opção `fresh`.

### 2. Resultados Finais Homologados

- **Quality Gates (8/8 PASS)**: `pnpm typecheck`, `pnpm lint` (0 erros, 45 warnings), `pnpm format:check`, `pnpm test`, `make orchestration-test` (38/38), `pnpm build`, `pnpm audit --audit-level=high` (0 vulns), `pnpm audit --audit-level=moderate` (0 vulns).
- **Campanha A (`PW_WORKERS=1`, `PW_RETRIES=0`)**: **81/81 PASS** (`/tmp/meetstack-r2-campaign-a-final-go/r2-results.xml`, 0 failures, 0 errors, 0 skips, 0 flaky, 0 interrupts).
- **Campanha B (`PW_WORKERS=2`, `PW_RETRIES=0`)**: **81/81 PASS** (`/tmp/meetstack-r2-campaign-b-final-go/r2-results.xml`, 0 failures, 0 errors, 0 skips, 0 flaky, 0 interrupts).
- **Identidade do Candidato**: `HEAD d5a9c505238ffadd5ac907e0ac35657b4b540f9e`, `meetstack-r1-api:latest` (`9d23d2bfd420`), `meetstack-r1-web:latest` (`116a3be8a65a`).
