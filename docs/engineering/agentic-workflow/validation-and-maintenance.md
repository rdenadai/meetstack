# Validation and maintenance

## Gate contract

Each result must include command, exit code, scope, duration when available, evidence, and one state: `PASS`, `FAIL`, `BLOCKED`, `NOT_RUN`, or `NOT_APPLICABLE`.

| Gate               | Command                                     | Current status                                                               |
| ------------------ | ------------------------------------------- | ---------------------------------------------------------------------------- |
| Workflow structure | `node scripts/agents/validate-workflow.mjs` | PASS; executed twice, idempotent output                                      |
| Formatting         | `pnpm format:check`                         | FAIL; two pre-existing dirty UI files are unformatted; initiative files pass |
| Lint               | `pnpm lint`                                 | PASS; 0 errors, 51 existing warnings                                         |
| Typecheck          | `pnpm typecheck`                            | PASS; Turbo 20/20 tasks                                                      |
| Unit/integration   | `pnpm test`                                 | PASS; Turbo 20/20 tasks                                                      |
| Orchestration      | `make orchestration-test`                   | PASS; 40 tests                                                               |
| Production build   | `pnpm build`                                | PASS; Turbo 11/11 tasks                                                      |
| E2E                | `pnpm test:e2e`                             | FAIL; 3 passed, 5 did not run, web server became unavailable                 |

This table is updated only with commands actually executed. Historical reports are references, not current evidence.

## Controlled scenarios

| Scenario                    | Expected behavior                                                 | Execution state                               |
| --------------------------- | ----------------------------------------------------------------- | --------------------------------------------- |
| Simple documentation change | Fast Track, minimal context, no delegation                        | Evaluated statically; no synthetic task run   |
| Frontend bug                | Standard Track, relevant skill, regression test, real user flow   | Evaluated statically                          |
| Auth/RBAC change            | Deep Track, security review, independent approval, relevant gates | Evaluated statically                          |
| Primary agent unavailable   | Explicit fallback preserving cost and permissions                 | Existing runtime paths inspected; not induced |
| Test failure                | Investigate and fix, never mask                                   | Policy defined; not induced                   |
| Interrupted task            | Checkpoint/handoff/recovery                                       | Checkpoint path exercised for this task       |
| Conflicting instructions    | Precedence applied and conflict recorded                          | Baseline observed; no conflict test generated |
| Known prior solution        | Search memory before re-investigation                             | Existing memory inventory inspected           |
| Unsafe external skill       | Reject or isolate before execution                                | Policy evaluated; no external install         |
| Repeated bootstrap          | Idempotent checks with no duplicate files                         | Validator executed twice; both runs passed    |

## Maintenance

- Run the validator after changing root policy, workflow docs, skills, or orchestration config.
- Review skill revisions, licenses, symlinks, and external hooks before updates.
- Review memory entries for evidence and staleness; do not duplicate ADRs or transient logs.
- Keep `orchestration.config.json` and runtime package tests as the source of truth for roster and FREE_ONLY behavior.
- Keep local continuity state ignored and never commit checkpoints, tokens, logs, or session artifacts.
- Re-run `ctx_doctor` after context-mode upgrades or stale-schema errors. Do not claim context persistence when it fails.

## Initiative result

Status: `COMPLETED_WITH_VALIDATION_BLOCKER`.

- Files changed by this initiative: the global policy and workflow sources under `$AGENT_WORKFLOW_ROOT` (default `~/workflow`); the MeetStack root policy overlay; five workflow documents under `docs/engineering/agentic-workflow/`; the validator at `scripts/agents/validate-workflow.mjs`; the central `code-review` skill protocol; orchestration safety fields and scheduling behavior in `packages/core/src/orchestration/`; orchestration regression tests; and the OpenCode health probe in `scripts/agents-orchestrator.ts`.
- Skill ownership: 11 reusable UI skills now resolve from `$AGENT_WORKFLOW_ROOT/.agents/skills` through MeetStack adapters. The ignored migration backup is retained in a local temporary directory outside the repository; `.github/skills/impeccable` remains a separate physical adapter because its hook and provenance require a follow-up review.
- Policy and behavior: root instructions now route to one versioned workflow; task tracks, handoffs, review, fallback, skills admission, and continuity are documented; failed evidence cannot complete a task; fallback preserves specialization; sensitive tasks cannot be reassigned to OpenCode; OpenCode health fails closed when its local endpoint is unavailable.
- Independent audit: Volta completed a read-only audit. It confirmed the Facade bridge is unavailable without `FACADE_SHIM_PATH`, identified false-positive OpenCode health and fallback/completion gaps, and reviewed the implemented fixes. It did not constitute a live cross-vendor Facade handoff.
- Security: no secrets or `.env` files were read; no external skill, plugin, model provider, or paid fallback was installed or enabled; FREE_ONLY remained active; the E2E rerun used `LOG_LEVEL=silent` and output filtering to avoid repeating fixture dumps.
- Migrations: none.
- Docker images and containers: none rebuilt or recreated because the required E2E gate failed.
- Runtime health: local FreeLLMAPI `HEALTHY`; OpenCode probe `OFFLINE`; configured agent matrix reports all four agents `AVAILABLE`; no application runtime deployment was performed.
- Residual risks: the Facade bridge remains blocked by missing `FACADE_SHIM_PATH`; context-mode remains unavailable because its database schema is stale; E2E requires follow-up on the web preview/server failure and the security-panel expectation mismatch; `.github/skills/impeccable` remains a divergent adapter pending hook/provenance review; orchestration status still reports configured availability separately from the OpenCode health probe.
- Next step: authorize/provide the Facade bridge and investigate the E2E web-server failure, then rerun `pnpm test:e2e` before any Docker rebuild.

## Final validation report

At the end of this initiative, the final report must state:

- Files changed by this initiative, separate from pre-existing dirty paths.
- Policy and behavior changes.
- Independent audit agent and findings, or the precise limitation.
- Every gate result and blocked/not-run reason.
- Security validation and external installation status.
- Migrations, Docker images, containers, runtime health: `NOT_APPLICABLE` for documentation-only changes.
- Residual risks, authorization requests, and next step.
