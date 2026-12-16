# MeetStack Appearance 3.0 — Evidence and Audit

Date: 2026-12-16

## Scope delivered

- Central Theme Registry with six families and twelve Light/Dark variants: `original`, `graphite`, `slate`, `midnight`, `stone`, `studio`.
- Independent `light` / `dark` / `system` appearance mode using the existing `prefers-color-scheme` provider with listener cleanup.
- Independent accent palette with 15 stable IDs (the ten suggested colors plus five legacy colors), including primary, foreground, accent, selected, ring, link, and interactive hover/active tokens.
- Configurable interface density (`compact`, `comfortable`, `spacious`) with motion and high-contrast integration in the Interface tab.
- Unified Theme Studio dialog with Themes, Colors, and Interface tabs, shared contextual preview (Workspace, Admin Center, Documentation Portal), temporary interface preview, apply/cancel/Escape/reset, retry on persistence failure, and focus restoration.
- Personal menu entries: Appearance opens Themes, Accent color opens Colors, Interface opens the Interface tab.
- Explicit precedence: personal override > workspace default > system default. Personal appearance fields use `null` for inheritance; workspace defaults define family, mode, and institutional color.
- Public/stage/participant isolation forces the safe original dark scope on public routes.
- Legacy preference migration (missing family → Original; existing mode/accent/density preserved) and atomic store behavior preserved.
- PT-BR and EN localization, docs updates, and real Playwright screenshots for all twelve variants and six accent combinations across Workspace, Admin Center, and Documentation Portal.

## Key files

| Area                     | Files                                                                                                                                                                                                |
| :----------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contracts                | `packages/contracts/src/settings.ts`                                                                                                                                                                 |
| Persistence and registry | `packages/core/src/settings/settings-service.ts`, `packages/core/src/settings/settings-registry.ts`                                                                                                  |
| Theme engine             | `apps/web/src/lib/theme-registry.ts`, `apps/web/src/lib/accent-tokens.ts`, `apps/web/src/lib/color.ts`                                                                                               |
| Providers                | `apps/web/src/context/ThemeContext.tsx`, `apps/web/src/context/UserPreferencesContext.tsx`, `apps/web/src/context/WorkspaceSettingsContext.tsx`, `apps/web/src/context/UserQuickSettingsContext.tsx` |
| Theme Studio             | `apps/web/src/components/theme-studio/ThemeStudioDialog.tsx`, `ThemePreview.tsx`, `ThemeFamilyThumbnail.tsx`                                                                                         |
| Existing UI integration  | `apps/web/src/components/settings/*`, `apps/web/src/components/quick-settings/UserAccountMenu.tsx`, `apps/web/src/components/Sidebar.tsx`, admin/docs sidebars and headers                           |
| Tokens and pre-hydration | `apps/web/src/index.css`, `apps/web/tailwind.config.js`, `apps/web/index.html`                                                                                                                       |
| Tests                    | `apps/web/test/appearance-engine.test.ts`, `apps/api/test/appearance-3.0.test.ts`, `e2e/appearance-3.0.spec.ts`, `e2e/accent-color-experience.spec.ts`                                               |
| Docs and evidence        | `docs/published/pt-BR/settings-modules-themes.md`, `docs/published/en/settings-modules-themes.md`, `docs/assets/appearance-3.0/`, `apps/web/public/docs/assets/appearance-3.0/`                      |

## Validation results

| Gate                                       | Result                                                                                       |
| :----------------------------------------- | :------------------------------------------------------------------------------------------- |
| Contrast matrix                            | 6 families × 2 variants × 15 accents = 180 combinations, 0 failures                          |
| `pnpm lint`                                | Passed (0 errors; pre-existing warnings only)                                                |
| `pnpm format:check`                        | Passed                                                                                       |
| `pnpm typecheck`                           | Passed (20/20 tasks)                                                                         |
| `pnpm test`                                | Passed (20/20 tasks; web 33 tests, API 163 passed / 6 skipped, core 138 passed / 20 skipped) |
| `pnpm build`                               | Passed (11/11 tasks)                                                                         |
| `pnpm audit --prod --audit-level=high`     | No known vulnerabilities                                                                     |
| `pnpm audit --prod --audit-level=moderate` | No known vulnerabilities                                                                     |
| `make orchestration-test`                  | Passed (40 tests)                                                                            |
| `node scripts/validate-i18n.mjs`           | Passed (10 namespaces, 1350 keys matched)                                                    |
| `node scripts/validate-docs.mjs`           | Passed (19 docs verified PT-BR/EN + index + README parity)                                   |
| Target E2E                                 | 16 passed (`appearance-3.0.spec.ts` 9, `accent-color-experience.spec.ts` 7)                  |

E2E coverage includes responsive viewports 1920×1080, 1440×900, 1366×768, 1024×768, 768×1024, and 390×844; temporary preview and cancel/Escape restore; persistence after reload; persistence failure retry; system mode OS changes; workspace inheritance and override preservation; reset overrides; Admin Center visual defaults save/reload; token consistency across Workspace/Admin/Docs; and public stage isolation.

## Screenshot evidence

- `docs/assets/appearance-3.0/variants/{original,graphite,slate,midnight,stone,studio}-{light,dark}.png` (12)
- `docs/assets/appearance-3.0/combos/{original-sage,graphite-blue,slate-emerald,midnight-cyan,stone-amber,studio-neutral}-{workspace,admin,docs}.png` (18)
- `docs/assets/appearance-3.0/theme-studio-desktop.png`
- `docs/assets/appearance-3.0/theme-studio-mobile.png`

The same 32 screenshots are exposed to the Documentation Portal at `/docs/assets/appearance-3.0/`.

## Audit notes

- No new runtime dependencies were added.
- Personal updates never write to workspace settings; workspace branding requires admin RBAC server-side and is audited.
- Partial preference and workspace PATCH payloads no longer inject schema defaults for omitted fields.
- Focus-visible indicators remain present; selection uses background, bold weight, check icon, and aria-checked without relying only on color.
- `prefers-reduced-motion` and the existing motion preference are respected.

## Orchestration participation

`make orchestration-status` and Facade showed all four roster agents available. This Appearance 3.0 implementation, evidence capture, and independent verification pass were executed by the OpenCode session (Bit-MM3-Audit, FREE_ONLY) under Helix (`agy`). Other agents in the shared repository were working on separate pre-existing scopes; no concurrent edits were made to Appearance 3.0 files.
