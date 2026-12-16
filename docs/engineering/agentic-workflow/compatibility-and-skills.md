# Agent and skill compatibility

This matrix records observed local capabilities. It does not infer capabilities from vendor names or documentation.

## Agents

| Agent       | Installed version                     | Observed interface                                                                  | Skills/MCP/hooks                                                                                     | Status                                                       |
| ----------- | ------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| Codex       | `codex-cli 0.177.1`                   | `exec`, `review`, `plugin`, `mcp`, `resume`, `doctor`, sandbox                      | Root/project `AGENTS.md`, MCP configured, hooks configured, sub-agent tool available in this session | AVAILABLE; HIGH tier configured locally.                     |
| Claude Code | `2.1.347`                             | Print mode, permissions, `--agents`, `--mcp-config`, `--plugin-dir`, fallback model | `CLAUDE.md`, skills, plugins, hooks, MCP                                                             | AVAILABLE; repository roster uses `freellm-fallback` medium. |
| OpenCode    | `v2.4.3`                              | `run`, `models`, `mcp`, `plugin`, `service`, `session`, `acp`                       | Project/global `AGENTS.md`, MCP and service config                                                   | Configured FREE_ONLY; health probe currently `OFFLINE`.      |
| Antigravity | `agy 1.5.31`; editor binary `1.107.0` | VS Code-compatible CLI, extensions, MCP, `chat`, `serve-web`                        | Project/global instruction discovery and editor integrations                                         | AVAILABLE; configured as orchestrator.                       |

No additional development agent was promoted into the project roster. `gemini` was not available as an executable in this environment.

The repository Facade helper requires `FACADE_SHIM_PATH`; it was unset during this audit. The four CLIs being installed is therefore not evidence that the Facade can dispatch them.

## Project skill inventory

Observed 11 top-level entries under `.agents/skills`, now symlinked to canonical copies under the configured global workflow root (`$AGENT_WORKFLOW_ROOT/.agents/skills`, default `~/workflow/.agents/skills`), with 9 Claude symlinks resolving through those adapters. `.github/skills/impeccable` remains a separate adapter pending hook review. Reusable skills are centralized in the workflow; this inventory tracks only project-specific skills and adapters.

| Skill family                                                                    | Status             | Decision                                                                                 |
| ------------------------------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------- |
| UI/UX local skills (`thinkui`, `uizze`, `impeccable`, `outclass`, design taste) | CANDIDATE          | Classify each for central reuse; keep locally only when it depends on MeetStack context. |
| `.agents/skills` symlinks                                                       | ADAPTER            | Point to `$AGENT_WORKFLOW_ROOT/.agents/skills`; do not edit both copies.                 |
| `.claude/skills` symlinks                                                       | ADAPTER            | Resolve through `.agents/skills`; do not edit both copies.                               |
| `.github/skills/impeccable`                                                     | SPECIALIZED        | Keep pending provenance and hook review; no automatic execution.                         |
| Downloaded `super-code-review`                                                  | EXTERNAL_CANDIDATE | Reuse the review protocol only after validation; do not install this incomplete copy.    |
| External skills not installed                                                   | EXPERIMENTAL       | Discover only; require license, revision, script, permission, and security review.       |

## Admission checklist

Before adding a skill, plugin, hook, MCP server, or script:

1. Record source, revision/version, license, purpose, activation criteria, compatible agents, dependencies, permissions, and overlap.
2. Review executable files, network calls, update mechanisms, prompt-injection risk, and data handling.
3. Pin a revision when supported. Do not run fetched installers automatically.
4. Test in read-only or isolated mode first.
5. Add to the registry only after explicit approval. Discovery alone is not approval.

## `super-code-review` audit

The downloaded copy was inspected read-only. Its useful, portable pieces belong in the central workflow review skill, not in this project overlay: explicit scope resolution, three concern-based lanes, inline review for small scopes, a four-subagent cap including one retry, structured findings, confidence thresholds, `pre_existing`, safe-autofix boundaries, and failed-lane coverage rules.

It was not installed or copied into the repository. Its `selftest.sh` currently fails because the download has no `templates/` directory and the expected OpenCode and Claude agent directories are not installed. The installer can remove targets with `rm -rf` when `--force` is used, writes outside the repository, and no license metadata was present in the inspected copy. These are reasons to require an intact, pinned source and explicit approval before any installation.
