## Summary

<!--
PR title MUST follow Conventional Commits (enforced by CI for SemVer & release automation):
  feat(scope): ...   -> minor bump
  fix(scope): ...    -> patch bump
  feat!(scope): ...  -> minor in 0.x / major in 1.x+
  docs|chore|ci|test -> no release bump unless labeled or release-scoped

Describe what changed, why, and the expected outcome.
-->

## Modules Affected

- [ ] Core / Settings / IAM
- [ ] Live Presentations
- [ ] Live Quiz
- [ ] Live Draw
- [ ] Word Cloud
- [ ] Mascot Racer
- [ ] Event CRM (Beta)
- [ ] Shared packages
- [ ] Infrastructure / Docker / CI
- [ ] Documentation only

## User Impact

<!-- Describe the user-visible impact and affected flows. Write "Internal only" if none. -->

## Release Notes

<!--
Contribute concise bilingual release notes. The release generator consumes these sections
and keeps PT-BR and EN changes aligned. Do not leave a translation pending for stable releases.
Mark internal-only changes below; never use that to hide breaking or security changes.
-->

**PT-BR:** <!-- e.g. Adiciona ... -->

**EN:** <!-- e.g. Adds ... -->

- [ ] Internal-only change (no user-facing release note required)

### Breaking Changes

<!-- Use **PT-BR:** and **EN:** fields when applicable, or write None. -->

None.

### Migrations

<!-- Schema, data, configuration, or persistence migration steps. Use None when not applicable. -->

None.

### Configuration Changes

<!-- New or changed environment variables, defaults, or deployment settings. Use None when not applicable. -->

None.

### Deprecations

<!-- Deprecated features, APIs, or configurations. Use None when not applicable. -->

None.

### Known Limitations

<!-- **PT-BR:** and **EN:** limitation notes, or write None. -->

None.

## Documentation Updated

- [ ] Published docs updated in PT-BR and EN (`docs/published/`)
- [ ] Release notes / changelog fragment not required (included in PR release notes above)
- [ ] ADR added/updated when architecture changed (`docs/decisions/`)
- [ ] Documentation checks pass (`pnpm docs:index`, validators)

## Quality Gates

- [ ] `pnpm format:check` passes
- [ ] `pnpm lint` passes
- [ ] `pnpm typecheck` passes
- [ ] `pnpm test` passes
- [ ] `pnpm build` passes
- [ ] Relevant regression tests added or updated
- [ ] i18n parity (`pt-BR` and `en`) verified when applicable
- [ ] Database migrations / Docker / Local-First / realtime validated when applicable

## Security

- [ ] No secrets, credentials, backups, or private evidence committed
- [ ] No new high or critical vulnerabilities introduced
- [ ] Authentication and authorization behavior preserved

## Compatibility and Rollback

<!-- Breaking changes, migration rollback steps, risks, or "Not applicable". -->

## Additional Notes

<!-- Decisions, limitations, related issues, or visual evidence for UI changes. -->
