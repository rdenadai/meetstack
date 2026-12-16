---
id: settings-modules-themes
title: "Settings, Modules and Themes"
description: "Guide to managerial settings, active modules, Theme Studio and token architecture in MeetStack."
category: administration
order: 2
locale: en
slug: settings-modules-themes
keywords:
  [
    "settings-modules-themes",
    "meetstack",
    "v0.2.0",
    "appearance 3.0",
    "theme studio",
  ]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/en/settings-modules-themes.md
visibility: public
---

# Settings, Modules and Themes

Guide to managerial settings, active modules, Theme Studio and token architecture in MeetStack.

## General settings

MeetStack settings are organized in groups accessible via the organizer panel. The main categories include:

### System

- **Language**: selection between `pt-BR` and `en`
- **Timezone**: event timezone configuration
- **Date and time**: display format on screens and reports
- **Maintenance mode**: activate or deactivate maintenance mode

### Features

- **Live Presentations**: enable or disable the live presentations engine
- **Live Raffle**: enable or disable CSPRNG raffles
- **Live Interactions**: enable or disable Quiz and Word Cloud
- **Mascot Racer**: enable or disable mascot races

### Security

- **Feature Flags**: experimental and transition flags
- **Rate Limiting**: request limits per IP/user
- **Session Timeout**: time until an inactive session expires
- **IP Allowlist**: addresses allowed for administrative access

## Available modules

MeetStack is a modular monorepo. Each module can be independently activated or deactivated via the Module Manager.

### Resources and modules (v0.2.0)

| Module                 | Description                                                                          | Status                        |
| :--------------------- | :----------------------------------------------------------------------------------- | :---------------------------- |
| **core**               | Module registration, sessions, Drizzle/Postgres, Redis, S3 storage and Feature Flags | ✅ Active                     |
| **contracts**          | Shared Zod schemas between frontend and backend                                      | ✅ Active                     |
| **ui**                 | Base components, QR Code, engagement shells and Markdown renderer                    | ✅ Active                     |
| **realtime**           | Socket.IO connection and events abstraction                                          | ✅ Active                     |
| **live-presentations** | Slides engine (Native/Slidev/PDF/PPTX), Q&A, polls, reactions and links              | ✅ Active                     |
| **live-raffle**        | CSPRNG raffle engine with Fisher-Yates shuffle and deferred revelation               | ✅ Active                     |
| **live-interactions**  | Live Quiz (authoritative timer, 3D podium) and Word Cloud (6 visualization modes)    | ✅ Active                     |
| **mascot-racer**       | Three.js gamified races with authoritative winner determination                      | ✅ Active                     |
| **crm**                | Event CRM (Beta) — Contacts, organizations, sponsors and activities                  | ⚠️ Beta (disabled by default) |

### Disabled modules

- **crm**: disabled by default. It can be enabled via Feature Flags in the settings panel.

## Appearance 3.0 and Theme Studio

Appearance 3.0 separates visual customization into four independent dimensions:

- **Theme family**: defines surfaces, sidebar, header, cards, popovers, inputs, borders, base typography, and contrast.
- **Appearance mode**: `light`, `dark`, or `system`.
- **Accent color**: applied to primary actions, links, selection, focus, switches, checkboxes, sliders, and progress bars.
- **Interface density**: `compact`, `comfortable`, or `spacious`.

Theme Studio merges the former **Appearance** and **Accent color** modals into a single accessible dialog with three tabs: **Themes**, **Colors**, and **Interface**. The personal menu opens the matching tab without losing the current route or state of tools in use.

### Theme families

Every family ships with Light and Dark variants, totaling twelve visual variants.

| Family                 | Personality | Characteristics                                                           |
| :--------------------- | :---------- | :------------------------------------------------------------------------ |
| **MeetStack Original** | Welcoming   | Natural sage tones with subtly green-tinted surfaces; existing default    |
| **Graphite**           | Executive   | Low-saturation charcoal monochrome with discreet borders                  |
| **Slate**              | Corporate   | Cool blue-gray with balanced contrast and technical table readability     |
| **Midnight**           | Technical   | Deep nocturnal navy, technical surfaces, discreet professional appearance |
| **Stone**              | Editorial   | Warm stone neutrals with comfortable reading surfaces                     |
| **Studio**             | Minimal     | Black and white with pronounced contrast and focus on actions             |

**System** mode follows `prefers-color-scheme`, automatically switching between the light and dark variant of the selected family without changing the family or accent color. The provider removes the media listener during cleanup.

### Independent accent color

The palette keeps the existing 15 stable color IDs. Primary suggested colors include Sage, Emerald, Cyan, Blue, Indigo, Violet, Pink, Red, Amber, and Neutral; Teal, Fuchsia, Rose, Orange, and Lime remain available for compatibility.

Each color produces distinct tokens for `primary`, `primary-foreground`, `accent`, `accent-foreground`, `selected`, `selected-foreground`, `ring`, `link`, `interactive-hover`, and `interactive-active`. Semantic colors (`destructive`, `success`, `warning`, `info`) remain independent from the accent: choosing Red does not make ordinary actions visually indistinguishable from destructive actions.

### Interface density

The **Interface** tab controls:

- **Compact**: denser tables, tighter spacing, and productivity focus.
- **Comfortable**: default balance between space and legibility.
- **Spacious**: more room for forms and navigation.

Density preserves accessible minimums for interactive controls and integrates existing motion and high-contrast preferences. Changes do not write to the backend on every click: previews are temporary and persistence only happens on **Apply changes**.

### Modal preview and behavior

On desktop the dialog is roughly 720–860 px wide and keeps header and footer accessible while content scrolls. On smaller screens content stacks or fills the viewport without horizontal overflow. The preview uses the same tokens as the live interface and can switch between **Workspace**, **Admin Center**, and **Documentation** using illustrative data with no real operations.

- **Apply changes**: validates the draft with Zod, persists through the Settings Service, updates the provider, shows feedback, and closes the dialog.
- **Cancel**, **Escape**, or closing the dialog: discards the draft and restores the confirmed state, returning focus to the trigger.
- **Restore default**: removes matching personal overrides so workspace inheritance and system defaults apply again.
- **Persistence failure**: keeps the draft, reports the error, and allows retry without showing false success.

### Preference precedence

Visual resolution follows this order:

1. Explicit personal preference.
2. Workspace default configuration.
3. System default.

Personal fields `themeFamily`, `theme`, and `accentColor` accept `null` to represent inheritance. Institutional workspace identity defines `defaultThemeFamily`, `defaultAppearanceMode`, and `accentColor`, with server-side administrative authorization and audit logging. Administrative changes do not overwrite explicit personal preferences; only users without an override inherit the new default.

### Token architecture

Central definitions live in:

- `packages/contracts/src/settings.ts`: Zod contracts, stable IDs, and allowed values.
- `apps/web/src/lib/theme-registry.ts`: central registry for the six families, variants, localized metadata, preference resolution, and contrast validation.
- `apps/web/src/lib/accent-tokens.ts`: independent palette, interactive token derivation, and contrast guarantees.
- `apps/web/src/index.css`: semantic CSS custom properties and pre-hydration fallback aligned with the registry.
- `apps/web/tailwind.config.js`: semantic token mapping for utilities.
- `apps/web/src/context/ThemeContext.tsx`: mode, family, and `prefers-color-scheme` listener.
- `apps/web/src/context/UserPreferencesContext.tsx`: precedence resolution, temporary preview, persistence, and isolation.

Semantic tokens include `background`, `foreground`, `card`, `card-foreground`, `popover`, `popover-foreground`, `secondary`, `secondary-foreground`, `muted`, `muted-foreground`, `border`, `input`, `ring`, `primary`, `primary-foreground`, `accent`, `accent-foreground`, `selected`, `selected-foreground`, `link`, `interactive-hover`, `interactive-active`, `destructive`, `destructive-foreground`, `success`, `warning`, `info`, `sidebar`, `sidebar-foreground`, `sidebar-accent`, `sidebar-accent-foreground`, `sidebar-border`, and `sidebar-ring`.

Tokens remain in HSL for compatibility with the existing Tailwind architecture. The automated matrix validates WCAG 2.2 AA contrast across 6 families × 2 variants × 15 accent colors (180 combinations), including normal text (4.5:1), components and focus (3:1), links, selection, sidebar, and destructive states.

### Creating a new theme family

Adding a family does not require duplicating components or per-screen rules:

1. Add the new ID to `THEME_FAMILY_VALUES` in `packages/contracts/src/settings.ts`.
2. Register the family in `apps/web/src/lib/theme-registry.ts` with localized PT-BR/EN names and descriptions plus Light/Dark tokens.
3. Mirror the pre-hydration fallback block in `apps/web/src/index.css` for the new family; the sync test and contrast matrix validate the values.
4. Run `pnpm typecheck`, `pnpm test`, and `pnpm build`. Components, dialogs, Admin Center, and Documentation Portal consume the new tokens automatically.

### Public interface isolation

Personal appearance preferences do not automatically change stages, public presentations, quiz sessions, public raffles, Word Cloud, Mascot Racer, or participant interfaces. Those routes keep their own tokens and visual identity rules, and the provider forces the public scope to the safe original dark variant for stage legibility. The workspace institutional color remains the shared reference.

### Migration and compatibility

- Missing family in legacy preferences migrates to **MeetStack Original**.
- Existing dark, light, or system theme is preserved as an explicit override.
- Existing color is preserved by ID or mapped to the closest palette equivalent.
- Existing density is preserved.
- Durable stores and the atomic write/fsync mechanism remain unchanged; no store is recreated or deleted.

### Visual evidence

The real captures below were produced with Playwright at 1440 × 900. The files also live in `docs/assets/appearance-3.0/` and are served from `/docs/assets/appearance-3.0/`.

| MeetStack Original Light                                                             | MeetStack Original Dark                                                            |
| :----------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| ![MeetStack Original Light](/docs/assets/appearance-3.0/variants/original-light.png) | ![MeetStack Original Dark](/docs/assets/appearance-3.0/variants/original-dark.png) |
| **Graphite Light**                                                                   | **Graphite Dark**                                                                  |
| ![Graphite Light](/docs/assets/appearance-3.0/variants/graphite-light.png)           | ![Graphite Dark](/docs/assets/appearance-3.0/variants/graphite-dark.png)           |
| **Slate Light**                                                                      | **Slate Dark**                                                                     |
| ![Slate Light](/docs/assets/appearance-3.0/variants/slate-light.png)                 | ![Slate Dark](/docs/assets/appearance-3.0/variants/slate-dark.png)                 |
| **Midnight Light**                                                                   | **Midnight Dark**                                                                  |
| ![Midnight Light](/docs/assets/appearance-3.0/variants/midnight-light.png)           | ![Midnight Dark](/docs/assets/appearance-3.0/variants/midnight-dark.png)           |
| **Stone Light**                                                                      | **Stone Dark**                                                                     |
| ![Stone Light](/docs/assets/appearance-3.0/variants/stone-light.png)                 | ![Stone Dark](/docs/assets/appearance-3.0/variants/stone-dark.png)                 |
| **Studio Light**                                                                     | **Studio Dark**                                                                    |
| ![Studio Light](/docs/assets/appearance-3.0/variants/studio-light.png)               | ![Studio Dark](/docs/assets/appearance-3.0/variants/studio-dark.png)               |

Theme Studio on desktop and mobile:

![Theme Studio desktop](/docs/assets/appearance-3.0/theme-studio-desktop.png)

![Theme Studio mobile](/docs/assets/appearance-3.0/theme-studio-mobile.png)

Independent family and accent combinations across Workspace, Admin Center, and Documentation Portal:

| Combination                   | Workspace                                                                                    | Admin Center                                                                         | Documentation Portal                                                               |
| :---------------------------- | :------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------- |
| **MeetStack Original + Sage** | ![Original Sage Workspace](/docs/assets/appearance-3.0/combos/original-sage-workspace.png)   | ![Original Sage Admin](/docs/assets/appearance-3.0/combos/original-sage-admin.png)   | ![Original Sage Docs](/docs/assets/appearance-3.0/combos/original-sage-docs.png)   |
| **Graphite + Blue**           | ![Graphite Blue Workspace](/docs/assets/appearance-3.0/combos/graphite-blue-workspace.png)   | ![Graphite Blue Admin](/docs/assets/appearance-3.0/combos/graphite-blue-admin.png)   | ![Graphite Blue Docs](/docs/assets/appearance-3.0/combos/graphite-blue-docs.png)   |
| **Slate + Emerald**           | ![Slate Emerald Workspace](/docs/assets/appearance-3.0/combos/slate-emerald-workspace.png)   | ![Slate Emerald Admin](/docs/assets/appearance-3.0/combos/slate-emerald-admin.png)   | ![Slate Emerald Docs](/docs/assets/appearance-3.0/combos/slate-emerald-docs.png)   |
| **Midnight + Cyan**           | ![Midnight Cyan Workspace](/docs/assets/appearance-3.0/combos/midnight-cyan-workspace.png)   | ![Midnight Cyan Admin](/docs/assets/appearance-3.0/combos/midnight-cyan-admin.png)   | ![Midnight Cyan Docs](/docs/assets/appearance-3.0/combos/midnight-cyan-docs.png)   |
| **Stone + Amber**             | ![Stone Amber Workspace](/docs/assets/appearance-3.0/combos/stone-amber-workspace.png)       | ![Stone Amber Admin](/docs/assets/appearance-3.0/combos/stone-amber-admin.png)       | ![Stone Amber Docs](/docs/assets/appearance-3.0/combos/stone-amber-docs.png)       |
| **Studio + Neutral**          | ![Studio Neutral Workspace](/docs/assets/appearance-3.0/combos/studio-neutral-workspace.png) | ![Studio Neutral Admin](/docs/assets/appearance-3.0/combos/studio-neutral-admin.png) | ![Studio Neutral Docs](/docs/assets/appearance-3.0/combos/studio-neutral-docs.png) |

## Admin Center 4.0

Admin Center 4.0 introduces an enhanced administration interface with advanced controls.

### Standalone navigation

Admin Center navigation operates independently from the main workspace, enabling quick access to critical settings without interrupting ongoing presentations.

### Institutional visual identity

Under **Visual identity**, authorized administrators define shared workspace defaults: default theme family, default mode, and institutional color. The section shows a default preview and explains precedence. Changes require server-side administrative RBAC, produce an audit event, and do not replace explicit personal choices.

### Users, roles, and RBAC matrix

Admin Center 4.0 manages users, the seeded system roles, and custom roles through the dynamic RBAC Permission Matrix:

| Role          | Scope     | Summary                                                             |
| :------------ | :-------- | :------------------------------------------------------------------ |
| **admin**     | Global    | All permissions, including IAM, roles, settings, modules, and audit |
| **organizer** | Workspace | Creates/operates event activities and exports results               |
| **host**      | Session   | Operates presentations, quizzes, raffles, and mascot races          |
| **moderator** | Session   | Moderates Q&A/word clouds and manages raffle registrations          |
| **viewer**    | Workspace | Read-only presentations and result exports                          |

Custom roles can combine permissions from the Permission Registry; templates such as `mc`, `presenter`, `volunteer`, `moderator`, and `tech-operator` are available as starting points. Session duties such as presenter or participant are not system IAM roles.

### Security

Active security policies include:

- Workspace isolation: overrides cannot bypass global blocks or Kill Switches.
- Essential module protection: modules `settings`, `feature_flags`, and `auth` cannot be accidentally disabled.
- Enforced policies for critical operations.

### Module Manager

Real-time availability control, lifecycle stages, workspace overrides, and full audit history of all changes.

Module Manager 3.0 organizes administration into five tabs: **Overview**, **Live engagement**, **Business**, **Platform**, and **System core**. Overview shows real availability and maturity metrics, protected components, active sessions, and operational alerts. Domain tabs expose the hierarchical tree with combinable filters for maturity, availability, resource type, and effective state.

Each resource opens in **Configure**, with internal tabs for overview, features, dependencies, access, and history. Availability changes that may interrupt dependents or active sessions show an impact confirmation before persistence. Critical components remain protected by server-side RBAC and kill-switch rules.

Tabs synchronize with `?tab=` and the `meetstack_module_manager_tab` local preference, supporting deep links, refresh, and back/forward navigation without losing context.

| Lifecycle status | Description    |
| :--------------- | :------------- |
| **PLANNED**      | Planned        |
| **DEVELOPMENT**  | In development |
| **ALPHA**        | Alpha          |
| **BETA**         | Beta           |
| **STABLE**       | Stable         |
| **DEPRECATED**   | Deprecated     |

### Infrastructure

Real-time status of Fastify, PostgreSQL, Redis, and Storage.

### Data & recovery

Backup, restoration, and disaster recovery procedures that keep data integrity.

### Audit

Complete change history with action labels and filtering by module, action, or user. All administrative operations are recorded and can be rolled back.

| Action                         | Description                |
| :----------------------------- | :------------------------- |
| **WORKSPACE_SETTINGS_UPDATED** | Workspace settings updated |
| **CREATED**                    | Configuration created      |
| **UPDATED**                    | Configuration updated      |
| **ENABLED**                    | Feature enabled            |
| **DISABLED**                   | Feature disabled           |
| **ROLLED_BACK**                | Change rolled back         |

Feature flags are managed in the panel and only affect the presentation layer, not the underlying domain logic.
