---
id: developer-guide
title: "Developer Guide — MeetStack v0.2.0"
description: "Guide for developers working with MeetStack: local environment, monorepo, APIs, contracts, modules and quality gates."
category: developers
order: 1
locale: en
slug: developer-guide
keywords: ["developer-guide", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/en/developer-guide.md
visibility: public
---

# Developer Guide — MeetStack v0.2.0

Guide for developers working with MeetStack: local environment, monorepo, APIs, contracts, modules, and quality gates.

## Environment Setup

### Prerequisites

- **Node.js** `>=24.0.0 <27.0.0` (`.nvmrc` points to Node 26 LTS; Docker images use `node:26-alpine`)
- **pnpm** `>=10.34.9 <11.0.0` (declared in `packageManager`)
- **Docker** and **Docker Compose** v2.20+ for the optional local-first infrastructure stack
- **Git**

### Install Dependencies

```bash
pnpm install
```

Local development and unit tests work with in-memory fallbacks when PostgreSQL/Redis/S3 are not configured. Docker Compose uses `infra/.env` (copy from `infra/.env.example`); optional local overrides follow `.env.example`.

### Available Scripts

| Script / Command                                        | Description                                                         |
| :------------------------------------------------------ | :------------------------------------------------------------------ |
| `pnpm dev`                                              | Start all workspaces in development (Turbo, parallel)               |
| `pnpm --filter @meetstack/api dev`                      | Start Fastify API (`tsx watch`, port 3001)                          |
| `pnpm --filter @meetstack/web dev`                      | Start Vite frontend (port 5173) and regenerate the docs index       |
| `pnpm docs:index`                                       | Build the documentation catalog/search index from `docs/published/` |
| `pnpm typecheck`                                        | TypeScript strict checks across workspaces                          |
| `pnpm lint`                                             | ESLint 10 static analysis                                           |
| `pnpm format` / `pnpm format:check`                     | Prettier write / check                                              |
| `pnpm test`                                             | Vitest unit and integration suites                                  |
| `pnpm test:e2e`                                         | Playwright E2E suite                                                |
| `pnpm build`                                            | Turborepo production build                                          |
| `make docker-up` / `make docker-down`                   | Start/stop the local Docker Compose stack                           |
| `make infra-status` / `make infra-check`                | Inspect stack status and live connectivity                          |
| `make orchestration-status` / `make orchestration-test` | Multi-agent roster status and orchestration tests                   |
| `pnpm admin:recover --email <email>`                    | Local administrator recovery CLI (requires `DATABASE_URL`)          |

### Monorepo Structure

```text
meetstack/
├── apps/          # Applications (web, api)
├── packages/      # Shared packages (contracts, core, ui, realtime, config)
├── modules/       # Isolated domain modules (live-presentations, live-raffle, live-interactions, mascot-racer, crm)
├── infra/         # Docker Compose profiles, env templates, reverse proxy configs
├── docs/          # Published guides, architecture, ADRs, engineering records, archive
├── e2e/           # Playwright suites
├── scripts/       # Backup/restore, validators, infra and orchestration utilities
└── Makefile       # Automation commands
```

## Package Overview

### `@meetstack/contracts`

- **Responsibility**: shared Zod schemas and types for frontend and backend (sessions, IAM, settings, modules, live activities).
- **Key locations**: `packages/contracts/src/`.

### `@meetstack/core`

- **Responsibility**: module registry, IAM/RBAC services and repositories, Settings Registry, Feature Flags, sessions, Drizzle/PostgreSQL, Redis and S3 adapters, atomic JSON stores, orchestration.
- **Key locations**: `packages/core/src/`, `packages/core/test/`.

### `@meetstack/ui`

- **Responsibility**: base components, dialogs, QR Code helpers, design tokens, Markdown rendering, and `MeetStackLogo`.
- **Key locations**: `packages/ui/src/`, `packages/ui/tokens/`.

### `@meetstack/realtime`

- **Responsibility**: Socket.IO connection and typed event envelope abstraction.
- **Key locations**: `packages/realtime/src/`.

### `@meetstack/config`

- **Responsibility**: shared TypeScript/tooling configuration presets.
- **Key locations**: `packages/config/`.

## Module Development

### Adding a New Module

1. **Create the directory**: `modules/<module-id>/`.
2. **Configure `package.json`** with dependencies on `@meetstack/contracts` and `@meetstack/core` (and UI/realtime packages as needed).
3. **Create `manifest.ts`** validated against `ToolManifestSchema`.
4. **Implement separated layers**:
   - `src/domain/`: pure entities, calculations, and business rules
   - `src/application/`: use cases and service orchestration
   - `src/infrastructure/`: adapters for storage, cache, or external APIs
   - `src/presentation/`: React components and shells
5. **Export entrypoints**: client (`src/index.ts`) and server (`src/server.ts`) when needed.
6. **Register and wire**:
   - API registration and routes in `apps/api/src/server.ts` and `apps/api/src/*-routes.ts`
   - Web navigation/catalog integration in `apps/web/src/`
   - Feature flags/availability defaults in `packages/core/src/settings/settings-registry.ts` when applicable
7. **Add tests** in `modules/<module-id>/test/` and E2E coverage in `e2e/` when user-facing.

### Module Structure Example

```text
modules/<module-id>/
├── manifest.ts          # Validated against ToolManifestSchema
├── package.json         # Workspace dependencies
├── src/
│   ├── domain/          # Entities and business rules
│   ├── application/     # Use cases
│   ├── infrastructure/  # Adapters (when needed)
│   └── presentation/    # React components
├── test/                # Unit and integration tests
└── e2e/                 # Playwright specs (when kept with the module)
```

## API Development

### Routes and Controllers

API routes live in `apps/api/src/` as Fastify route modules (for example `auth-routes.ts`, `rbac-routes.ts`, `settings-routes.ts`, `crm-routes.ts`). Follow these rules:

- Validate input (body, query, params) with **Zod** at boundaries.
- Enforce **authentication and RBAC/feature guards** before business logic; modules are registered in the module registry.
- Use the repository/service layer in `@meetstack/core` for persistence and authorization decisions.
- Validate environment variables at startup via Zod (`apps/api/src/env.ts`).
- Apply rate limiting/critical-operation protections where configured.

### Example Route Pattern

```typescript
// apps/api/src/example-routes.ts
import type { FastifyInstance } from "fastify";
import { z } from "zod";

const ExampleInputSchema = z.object({ title: z.string().min(1).max(160) });

export function registerExampleRoutes(app: FastifyInstance) {
  app.post("/api/example", async (request, reply) => {
    const input = ExampleInputSchema.parse(request.body);
    // Authorization and business logic are handled by the route guard/service.
    return reply.code(201).send({ title: input.title });
  });
}
```

### Request Context

Authorization and request metadata are applied through Fastify hooks (`auth-middleware.ts`, `authorization-middleware.ts`, `feature-guard.ts`). Session identity comes from the IAM cookie, and private mutations use the CSRF header. Unlike tRPC-style handlers, MeetStack routes use Fastify request/reply objects directly.

### Environment Variables

Environment variables are validated in `apps/api/src/env.ts` with Zod. Important groups include:

```env
PORT=3001
HOST=0.0.0.0
NODE_ENV=development
DATABASE_URL=postgres://meetstack:meetstack_secret@localhost:5432/meetstack
REDIS_URL=redis://localhost:6379
STORAGE_MODE=local
S3_ENDPOINT=http://localhost:9000
S3_BUCKET=meetstack
TUNNEL_MODE=off
MEETSTACK_BOOTSTRAP_TOKEN=
```

See `.env.example` and `infra/.env.example` for the complete list; Docker Compose uses `infra/.env`.

## Testing

### Unit Tests

```bash
pnpm test
```

Tests live in package/app/module `test/` directories (for example `packages/core/test/`, `apps/api/test/`, `apps/web/test/`, `modules/*/test/`). Some integration suites require PostgreSQL or Redis and skip when the corresponding environment variables are absent.

### E2E Tests

```bash
pnpm test:e2e
```

Playwright specs live in `e2e/` and cover critical journeys: organizer setup, live presentations, quiz, raffle, word cloud, mascot racer, settings/IAM/RBAC, documentation portal, and accessibility/responsive flows.

### Test Skips

Some tests are conditional on environment variables (for example database-backed PostgreSQL or external-server E2E flags). Consult the test files for exact skip conditions; never mask failures by inventing evidence.

## Quality Gates

Before any PR is considered complete, the applicable gates must pass:

```bash
# 1. TypeScript typecheck (strict mode)
pnpm typecheck

# 2. ESLint static analysis (v10)
pnpm lint

# 3. Prettier formatting check
pnpm format:check

# 4. Unit and integration tests with Vitest
pnpm test

# 5. Multi-agent orchestration and model rotation tests
make orchestration-test

# 6. Production build (Turborepo)
pnpm build

# 7. E2E tests with Playwright (Chromium)
pnpm test:e2e
```

Documentation/workflow changes additionally require:

```bash
pnpm docs:index
node scripts/validate-docs.mjs
node scripts/validate-i18n.mjs
node scripts/validate-readme-parity.mjs
node scripts/agents/validate-workflow.mjs
```

## Contributing

### Code of Conduct

- Be respectful in issues and PRs
- Use inclusive language
- No tolerance for discrimination or harassment

### Pull Request Process

1. **Fork the repository** and create a branch from `main`
2. **Create a feature branch** (for example `feat/<scope>`)
3. **Implement the change** following this guide and `AGENTS.md`
4. **Run all applicable quality gates** before submitting, and include real evidence
5. **Write a clear commit message** following Conventional Commits
6. **Submit the PR** using the repository template

### Conventional Commits

```text
type(scope): description

# Types:
feat:     new functionality
fix:      bug fix
docs:     documentation
style:    formatting
refactor: behavior-preserving refactoring
perf:     performance improvement
test:     tests
chore:    maintenance/build changes

# Example:
feat(raffle): add deferred-reveal feature flag
fix(quiz): handle timer expiry edge case
docs: update developer guide
```

### Git Branching Model

- **main**: deployable, protected branch
- **feat/\***: feature branches
- **fix/\***: bug fixes
- **release/\***: release candidates
- **chore/\***, **docs/\***: maintenance and documentation

### Code Review

PRs require review according to repository governance and `CONTRIBUTING.md`. Architectural changes and new modules require an ADR in `docs/decisions/`. Never publish, tag, or push from an unapproved local change.
