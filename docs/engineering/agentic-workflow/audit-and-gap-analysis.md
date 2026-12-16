# Audit and gap analysis

Date: 2026-12-16 UTC. Scope: repository-local agent workflow and relevant global configuration names. No secret values were read. The worktree was already dirty before this initiative.

## Baseline evidence

- Branch: `feat/settings-admin-3.0` at `641965a`.
- Existing worktree: 159 tracked paths changed in the initial diff summary, plus many untracked files and directories. This is pre-existing user work and remains untouched.
- Root `AGENTS.md`: 241 lines, combining policy, architecture, validation, agent roles, model catalog, Make targets, and product-specific requirements.
- Registered roster: four agents in `orchestration.config.json`; `make agents-check` reported all four `AVAILABLE`.
- Live checks: FreeLLMAPI reported `HEALTHY`; OpenCode reported `ACTIVE`; `make opencode-check` reported 12 eligible FREE_ONLY models.
- Project skills: 11 top-level entries under `.agents/skills`, 10 Claude entries, 9 Claude symlinks to the project canonical copies, and one separate GitHub skill tree. 13 `SKILL.md` files were found and all had minimal frontmatter.
- `Makefile` exposes orchestration status, health, model policy, and orchestration tests. `package.json` exposes typecheck, lint, format, test, build, and E2E scripts, while `check:all` does not include E2E or orchestration tests.
- Continuity CLI is installed under the user home at `~/.agents/continuity/bin/agent-continuity.mjs` but `agent-continuity` is not on this shell `PATH`. Project continuity state is ignored as intended.
- Context-mode health is partial: `ctx_resume` failed because its database schema is stale (`v10`, expected `v6`); `ctx_doctor` reported D8 `FAIL`. This is a tool-environment limitation, not a repository change.
- Independent audit: the Facade bridge was not invokable because `FACADE_SHIM_PATH` is unset. The audit also found false-positive OpenCode health, fallback privacy gaps, completion accepted with failed evidence, duplicated checkpoint stores, and seed-model provenance limits.

Historical CI documents claim prior PASS results, but those claims were not reused as current evidence because the worktree changed after those reports.

## Classification

| Component                             | Status           | Evidence and action                                                                                                         |
| ------------------------------------- | ---------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Root `AGENTS.md`                      | IMPROVE          | Keep as canonical entrypoint; move detailed project context to linked docs.                                                 |
| `orchestration.config.json`           | KEEP             | Existing Facade roster, FREE_ONLY, fallback, privacy, and retry policy are useful and already tested.                       |
| `packages/core/src/orchestration/`    | KEEP             | Existing availability, scheduler, checkpoint, sensitive-data filter, and task abstractions are the runtime source of truth. |
| `Makefile` orchestration targets      | KEEP             | Existing status, checks, model inspection, recovery, and test commands are reusable.                                        |
| `.agents/skills`                      | CONSOLIDATE      | Project entries now point to central workflow skills through symlinks; keep only project-specific adapters locally.         |
| `.claude/skills`                      | CONSOLIDATE      | Existing symlinks are compatible adapters. Keep the separate `impeccable` implementation under review.                      |
| `.github/skills` and `.github/agents` | IMPROVE          | Versioned, but provenance and intended runtime ownership must be documented before adding more.                             |
| `memory/`                             | IMPROVE          | Existing IAM notes are useful but need a stable solution schema and obsolescence review.                                    |
| `.agents/continuity/`                 | KEEP             | Local, ignored checkpoints and handoffs follow the canonical continuity protocol.                                           |
| `docs/agents/SKILLS-INVENTORY.md`     | IMPROVE          | Existing UI-focused inventory is not a general registry; link it to the policy and label scope.                             |
| Global instruction files              | CONSOLIDATE      | Project/global policies overlap. Runtime-specific adapters must reference policy instead of copying it.                     |
| `REMOVE_CANDIDATE` items              | REMOVE_CANDIDATE | None removed. No deletion is authorized by this initiative.                                                                 |

## Independent audit findings

The delegated read-only audit completed after the baseline. Its findings were reviewed against source before implementation:

| Finding                                                             | Action                                                                                                      | Result                                                                                                           |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Facade bridge unavailable without `FACADE_SHIM_PATH`                | Do not install or enable an external bridge implicitly. Record as blocked and fail closed in documentation. | BLOCKED by environment/authorization.                                                                            |
| OpenCode health reported active without a probe                     | Probe the local health endpoint and report offline on connection failure.                                   | Implemented in `scripts/agents-orchestrator.ts`.                                                                 |
| Fallback did not reapply free-model safety                          | Persist safe/unsafe classification and filter OpenCode during reassignment.                                 | Implemented in `TaskScheduler`, with regression coverage in the orchestration suite.                             |
| Failed evidence could still complete a task                         | Block completion and persist failed evidence.                                                               | Implemented in `TaskScheduler`, with regression coverage.                                                        |
| Fallback ignored task specialization                                | Preserve task category and use its fallback chain.                                                          | Implemented for newly scheduled tasks; legacy checkpoints without category fail closed to available safe agents. |
| Checkpoint stores differ (`.orchestration` vs `.agents/continuity`) | Do not merge state stores in this change; document runtime ownership and avoid claiming equivalence.        | Pending deeper runtime migration.                                                                                |
| `$schema` target and skill lock/inventory drift                     | Do not rewrite user-owned config or skills during this task.                                                | Pending explicit maintenance change.                                                                             |

## Maturity assessment

Scores are evidence-based: 0 absent, 1 informal, 2 partial, 3 defined, 4 validated/automated, 5 optimized/evolving.

| Domain               | Score | Evidence                                            | Gap and priority                                                                                          |
| -------------------- | ----: | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Governance           |     3 | Root policy, security docs, orchestration config    | Policy was too broad and duplicated. Consolidate, P1.                                                     |
| Agent discovery      |     3 | Four-agent config, live `agents-check`              | CLI capability matrix was undocumented. Improve, P1.                                                      |
| Skill discovery      |     2 | Installed project skills and skills inventory       | No approval/provenance registry for general skills. Improve, P1.                                          |
| Skill management     |     2 | Symlinks and UI maintenance scripts                 | No consistent update, license, overlap, or rejection record. Improve, P1.                                 |
| Context engineering  |     2 | RTK and context-mode configured                     | Progressive disclosure was not a repository policy; context-mode currently has stale schema. Improve, P1. |
| Planning             |     2 | Informal plans and historical reports               | No task-track contract. Improve, P1.                                                                      |
| Orchestration        |     3 | Facade config, scheduler, availability, checkpoints | Ownership/handoff contract was scattered. Consolidate, P1.                                                |
| Implementation       |     3 | Existing project architecture and Make targets      | Workflow did not map roles to risk. Improve, P2.                                                          |
| Code review          |     2 | Historical independent audit reports                | Google review principles were not codified in one policy. Improve, P1.                                    |
| Tests                |     4 | Unit, orchestration, build, E2E commands and CI     | Current execution still required after documentation edits. Verify, P1.                                   |
| Security             |     3 | Security policy, sensitive-data filter, FREE_ONLY   | External skill/plugin admission process was implicit. Improve, P1.                                        |
| Git workflow         |     3 | CONTRIBUTING and dirty-worktree rules               | No explicit baseline/rollback contract for agent tasks. Improve, P2.                                      |
| CI/CD                |     4 | Reusable CI and security workflows                  | Workflow validator is now added; current gates remain to run. Verify, P1.                                 |
| Documentation        |     3 | Extensive CI/architecture docs                      | Agent docs were redundant and dispersed. Consolidate, P1.                                                 |
| Persistent knowledge |     2 | `memory/` and continuity checkpoints                | No stable learning schema or freshness policy. Improve, P1.                                               |
| Cost control         |     4 | FREE_ONLY registry and scheduler                    | Preserve; verify catalog freshness before relying on it.                                                  |
| Observability        |     2 | Agent status and scheduler output                   | No standard evidence record for every gate. Improve, P2.                                                  |
| Failure recovery     |     3 | Continuity protocol and checkpoint store            | CLI PATH mismatch and context-mode stale DB reduce operability. Improve, P1.                              |
| Handoff              |     2 | Handoff artifacts exist, contract is distributed    | Define one compact packet. Improve, P1.                                                                   |
| Developer experience |     3 | Make targets and RTK                                | Entry point and maintenance guide were missing. Improve, P2.                                              |

## External references consulted

The following were inspected beyond README-only summaries:

| Reference                                                  | Revision/version observed                                                      | Adapted practice                                                                               |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Agent Skills specification, `agentskills.io/specification` | Website consulted 2026-12-16                                                   | `SKILL.md` frontmatter, portable folders, progressive disclosure, optional references/scripts. |
| skills.sh docs                                             | Website consulted 2026-12-16                                                   | Discovery catalog only; review provenance and security before install.                         |
| `EveryInc/compound-engineering-plugin`                     | `main` at `6ac8fc35e542f97f803031191513d17d99ba4999`; plugin metadata `3.30.5` | Brainstorm/plan/work/review/compound loop and small changes. No plugin installed.              |
| `google/skills`                                            | `main` at `a971ccc41adbc0dba995820afeaf496b32fb3087`; Apache-2.0               | Select skills by actual technology, use standard Agent Skills layout. No skills installed.     |
| `google/eng-practices`                                     | `master` at `3bb3ec25b3b0199f4940b1aa75f0ac5c5753301c`                         | Review for overall code health, facts over preference, small changes, explicit Nits.           |

## Migration plan

1. Keep the existing runtime orchestration and cost controls.
2. Make root `AGENTS.md` a short policy entrypoint and move project specifics to linked docs.
3. Consolidate workflow, role, handoff, review, security, rollback, and learning rules in the operating model.
4. Add a read-only workflow validator using Node standard library only.
5. Keep candidate removals and external installations pending explicit authorization.
6. Run documentation/workflow checks, then project gates. Record blocked gates rather than simulating them.

## Additional skill reuse audit

The downloaded `super-code-review` package was inspected read-only. Its review protocol is reusable and has been adopted in `operating-model.md`: explicit scope and intent, three concern-based lanes, inline review for small scopes, a four-subagent cap including one retry, structured `P0`-`P3` findings with confidence and `pre_existing`, safe-autofix boundaries, and explicit coverage gaps when a lane fails.

The package was not installed or copied. Its own `selftest.sh` failed because the download lacks `templates/` and the expected installed agent directories. Its installer can remove external targets with `rm -rf` under `--force`, and no license metadata was present in the inspected copy. The checklists remain an external candidate pending an intact pinned source and explicit approval.

## External audit limitation

The independent auditor used the available sub-agent transport rather than a second vendor process. The repository Facade bridge itself was unavailable, so this is independent analysis, not proof of a live cross-vendor Facade handoff.
