# MeetStack workflow overlay

Reusable workflow policy, routing, review, handoff, continuity, and skills are
maintained centrally in the configured global workflow root (`$AGENT_WORKFLOW_ROOT`, default `~/workflow`). This document records only
the MeetStack-specific choices that specialize that workflow.

## Track mapping

| MeetStack task                                                                            | Track    | Local evidence                                                                                                         |
| ----------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------- |
| Documentation or low-risk configuration                                                   | Fast     | Focused diff and project validator when workflow files change.                                                         |
| Feature, bug fix, or localized refactor                                                   | Standard | Acceptance criteria, relevant tests, typecheck, lint, and project review.                                              |
| IAM/RBAC, persistence, infrastructure, concurrency, security, release, or workflow change | Deep     | Dirty-worktree baseline, risk analysis, independent review, full relevant gates, runtime evidence, and rollback scope. |

The global workflow defines the lifecycle and review contract. Do not copy
those rules into this project document.

## Local routing

- Backend, persistence, security, and contracts use the project architecture
  in [project-context.md](project-context.md) and the relevant central skill.
- Frontend work loads only the central frontend/UI skills that are relevant;
  project UI skills are adapters or project-specific exceptions.
- Workflow and orchestration work must preserve `FREE_ONLY`, the configured
  roster, checkpoints, and the project validator.
- If the Facade or a required external service is unavailable, the task is
  `BLOCKED`; do not silently replace the authorized orchestration path.

## Local handoff evidence

In addition to the central handoff contract, record:

- affected package, module, or application;
- API, persistence, authorization, or UI contract affected;
- project gates executed and their exact result;
- Docker images, containers, migrations, and runtime health when applicable;
- known pre-existing dirty paths kept outside the task scope.

## Local rollback boundary

Rollback is limited to files changed for the current MeetStack task. Never
revert unrelated worktree changes. Runtime rollback must use the project's
official Docker, migration, and release mechanisms described in
[project-context.md](project-context.md).
