# Agentic engineering workflow

This is the MeetStack project overlay for the global agent workflow. Reusable policy and procedures belong in the configured global workflow root (`$AGENT_WORKFLOW_ROOT`, default `~/workflow`); this directory contains only project context, local deviations, and evidence.

## Documents

| Document                                                       | Purpose                                                                                                                      |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| [project-context.md](project-context.md)                       | Architecture boundaries, project gates, security rules, and local runtime constraints preserved from the former `AGENTS.md`. |
| [audit-and-gap-analysis.md](audit-and-gap-analysis.md)         | Read-only baseline, evidence, maturity scores, classifications, external references, and migration plan.                     |
| [operating-model.md](operating-model.md)                       | MeetStack-specific routing and deviations from the global workflow.                                                          |
| [compatibility-and-skills.md](compatibility-and-skills.md)     | Observed agent capabilities, project-specific skill adapters, provenance, and compatibility limits.                          |
| [validation-and-maintenance.md](validation-and-maintenance.md) | Gate contract, scenarios, evidence format, maintenance, and final validation report.                                         |

## Canonical sources

- Global policy and procedures: `$AGENT_WORKFLOW_ROOT/rules.md`, `$AGENT_WORKFLOW_ROOT/workflows/`, and `$AGENT_WORKFLOW_ROOT/skills/`.
- Project overlay: repository root `AGENTS.md`.
- Runtime roster and cost policy: `orchestration.config.json` and `packages/core/src/orchestration/`.
- Local continuity and fallback: `~/.agents/continuity/PROTOCOL.md` and `agent-continuity` CLI.
- Project quality gates: `Makefile`, `package.json`, and `.github/workflows/ci-reusable.yml`.
- Skills: central workflow skills first; project `.agents/skills/` only for MeetStack-specific skills or compatibility adapters.

## Change rule

Change one policy source, update this index if needed, run the workflow validator, and record evidence. Do not delete `REMOVE_CANDIDATE` material without explicit authorization.
