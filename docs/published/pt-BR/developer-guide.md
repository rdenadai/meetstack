---
id: developer-guide
title: "Developer Guide — MeetStack v0.2.0"
description: "Guia para desenvolvedores do MeetStack: ambiente local, monorepo, APIs, contratos, módulos e quality gates."
category: developers
order: 1
locale: pt-BR
slug: developer-guide
keywords: ["developer-guide", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/pt-BR/developer-guide.md
visibility: public
---

# Developer Guide — MeetStack v0.2.0

Guia para desenvolvedores do MeetStack: ambiente local, monorepo, APIs, contratos, módulos e quality gates.

## Configuração do ambiente

### Pré-requisitos

- **Node.js** `>=24.0.0 <27.0.0` (`.nvmrc` aponta para Node 26 LTS; imagens Docker usam `node:26-alpine`)
- **pnpm** `>=10.34.9 <11.0.0` (declarado em `packageManager`)
- **Docker** e **Docker Compose** v2.20+ para a stack local-first opcional
- **Git**

### Instalação de dependências

```bash
pnpm install
```

Desenvolvimento local e testes unitários funcionam com fallbacks em memória quando PostgreSQL/Redis/S3 não estão configurados. O Docker Compose usa `infra/.env` (copiado de `infra/.env.example`); overrides locais opcionais seguem `.env.example`.

### Scripts disponíveis

| Script / Comando                                        | Descrição                                                        |
| :------------------------------------------------------ | :--------------------------------------------------------------- |
| `pnpm dev`                                              | Inicia todos os workspaces em desenvolvimento (Turbo, paralelo)  |
| `pnpm --filter @meetstack/api dev`                      | Inicia API Fastify (`tsx watch`, porta 3001)                     |
| `pnpm --filter @meetstack/web dev`                      | Inicia frontend Vite (porta 5173) e regenera o índice de docs    |
| `pnpm docs:index`                                       | Gera catálogo/índice de busca a partir de `docs/published/`      |
| `pnpm typecheck`                                        | Verificação TypeScript estrita nos workspaces                    |
| `pnpm lint`                                             | Análise estática ESLint 10                                       |
| `pnpm format` / `pnpm format:check`                     | Escrita / verificação Prettier                                   |
| `pnpm test`                                             | Suítes unitárias e de integração Vitest                          |
| `pnpm test:e2e`                                         | Suíte E2E Playwright                                             |
| `pnpm build`                                            | Build de produção Turborepo                                      |
| `make docker-up` / `make docker-down`                   | Sobe/para a stack Docker Compose local                           |
| `make infra-status` / `make infra-check`                | Inspeciona status da stack e conectividade ao vivo               |
| `make orchestration-status` / `make orchestration-test` | Status do roster multiagente e testes de orquestração            |
| `pnpm admin:recover --email <email>`                    | CLI local de recuperação de administrador (exige `DATABASE_URL`) |

### Estrutura do monorepo

```text
meetstack/
├── apps/          # Aplicações (web, api)
├── packages/      # Pacotes compartilhados (contracts, core, ui, realtime, config)
├── modules/       # Módulos de domínio isolados (live-presentations, live-raffle, live-interactions, mascot-racer, crm)
├── infra/         # Perfis Docker Compose, templates de ambiente, configs de proxy reverso
├── docs/          # Guias publicados, arquitetura, ADRs, registros de engenharia, arquivo
├── e2e/           # Suítes Playwright
├── scripts/       # Utilitários de backup/restore, validadores, infra e orquestração
└── Makefile       # Comandos de automação
```

## Visão dos pacotes

### `@meetstack/contracts`

- **Responsabilidade**: schemas Zod e tipos compartilhados entre frontend e backend (sessões, IAM, settings, módulos, atividades ao vivo).
- **Localização**: `packages/contracts/src/`.

### `@meetstack/core`

- **Responsabilidade**: registro de módulos, serviços e repositórios IAM/RBAC, Settings Registry, Feature Flags, sessões, adaptadores Drizzle/PostgreSQL, Redis e S3, stores JSON atômicos e orquestração.
- **Localização**: `packages/core/src/`, `packages/core/test/`.

### `@meetstack/ui`

- **Responsabilidade**: componentes base, diálogos, helpers de QR Code, tokens de design, renderização Markdown e `MeetStackLogo`.
- **Localização**: `packages/ui/src/`, `packages/ui/tokens/`.

### `@meetstack/realtime`

- **Responsabilidade**: abstração de conexão Socket.IO e envelope tipado de eventos.
- **Localização**: `packages/realtime/src/`.

### `@meetstack/config`

- **Responsabilidade**: presets compartilhados de configuração TypeScript e ferramentas.
- **Localização**: `packages/config/`.

## Desenvolvimento de módulos

### Adicionando um novo módulo

1. **Crie o diretório**: `modules/<module-id>/`.
2. **Configure `package.json`** com dependências de `@meetstack/contracts` e `@meetstack/core` (e pacotes de UI/realtime quando necessário).
3. **Crie `manifest.ts`** validado contra `ToolManifestSchema`.
4. **Implemente as camadas separadas**:
   - `src/domain/`: entidades puras, cálculos e regras de negócio
   - `src/application/`: casos de uso e orquestração de serviços
   - `src/infrastructure/`: adaptadores de storage, cache ou APIs externas
   - `src/presentation/`: componentes React e shells
5. **Exporte os entrypoints**: cliente (`src/index.ts`) e servidor (`src/server.ts`) quando necessário.
6. **Registre e conecte**:
   - Registro na API e rotas em `apps/api/src/server.ts` e `apps/api/src/*-routes.ts`
   - Navegação/catálogo web em `apps/web/src/`
   - Defaults de feature flags/disponibilidade em `packages/core/src/settings/settings-registry.ts` quando aplicável
7. **Adicione testes** em `modules/<module-id>/test/` e cobertura E2E em `e2e/` quando houver interface.

### Exemplo de estrutura de módulo

```text
modules/<module-id>/
├── manifest.ts          # Validado contra ToolManifestSchema
├── package.json         # Dependências do workspace
├── src/
│   ├── domain/          # Entidades e regras de negócio
│   ├── application/     # Casos de uso
│   ├── infrastructure/  # Adaptadores (quando necessário)
│   └── presentation/    # Componentes React
├── test/                # Testes unitários e de integração
└── e2e/                 # Specs Playwright (quando mantidas no módulo)
```

## Desenvolvimento de API

### Rotas e controllers

As rotas da API ficam em `apps/api/src/` como módulos de rota Fastify (por exemplo `auth-routes.ts`, `rbac-routes.ts`, `settings-routes.ts`, `crm-routes.ts`). Siga estas regras:

- Valide entradas (body, query, params) com **Zod** nas fronteiras.
- Aplique **autenticação e guards de RBAC/feature** antes da lógica de negócio; módulos são registrados no module registry.
- Use a camada de repositório/serviço em `@meetstack/core` para persistência e decisões de autorização.
- Valide variáveis de ambiente no startup via Zod (`apps/api/src/env.ts`).
- Aplique rate limiting/proteções de operações críticas quando configurado.

### Exemplo de padrão de rota

```typescript
// apps/api/src/example-routes.ts
import type { FastifyInstance } from "fastify";
import { z } from "zod";

const ExampleInputSchema = z.object({ title: z.string().min(1).max(160) });

export function registerExampleRoutes(app: FastifyInstance) {
  app.post("/api/example", async (request, reply) => {
    const input = ExampleInputSchema.parse(request.body);
    // Autorização e lógica de negócio são tratadas pelo guard/serviço da rota.
    return reply.code(201).send({ title: input.title });
  });
}
```

### Contexto da requisição

Autorização e metadados da requisição são aplicados por hooks Fastify (`auth-middleware.ts`, `authorization-middleware.ts`, `feature-guard.ts`). A identidade da sessão vem do cookie IAM e mutações privadas usam o cabeçalho CSRF. Diferentemente de handlers no estilo tRPC, as rotas do MeetStack usam diretamente `request`/`reply` do Fastify.

### Variáveis de ambiente

As variáveis de ambiente são validadas em `apps/api/src/env.ts` com Zod. Grupos importantes incluem:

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

Consulte `.env.example` e `infra/.env.example` para a lista completa; o Docker Compose usa `infra/.env`.

## Testes

### Testes unitários

```bash
pnpm test
```

Os testes ficam nos diretórios `test/` de pacotes/apps/módulos (por exemplo `packages/core/test/`, `apps/api/test/`, `apps/web/test/`, `modules/*/test/`). Algumas suítes de integração exigem PostgreSQL ou Redis e são puladas quando as variáveis de ambiente correspondentes não estão presentes.

### Testes E2E

```bash
pnpm test:e2e
```

As specs Playwright ficam em `e2e/` e cobrem fluxos críticos: configuração inicial do organizador, apresentações ao vivo, quiz, sorteio, nuvem de palavras, mascot racer, configurações/IAM/RBAC, portal de documentação e fluxos de acessibilidade/responsividade.

### Skips de testes

Alguns testes são condicionais a variáveis de ambiente (por exemplo PostgreSQL ou flags de servidor externo em E2E). Consulte os arquivos de teste para as condições exatas de skip; nunca mascare falhas inventando evidências.

## Quality gates

Antes de considerar um PR concluído, os portões aplicáveis devem passar:

```bash
# 1. Verificação TypeScript (modo estrito)
pnpm typecheck

# 2. Análise estática ESLint (v10)
pnpm lint

# 3. Verificação de formatação Prettier
pnpm format:check

# 4. Testes unitários e de integração com Vitest
pnpm test

# 5. Testes de orquestração multiagente e rotação de modelos
make orchestration-test

# 6. Build de produção (Turborepo)
pnpm build

# 7. Testes E2E com Playwright (Chromium)
pnpm test:e2e
```

Alterações de documentação/workflow também exigem:

```bash
pnpm docs:index
node scripts/validate-docs.mjs
node scripts/validate-i18n.mjs
node scripts/validate-readme-parity.mjs
node scripts/agents/validate-workflow.mjs
```

## Contribuição

### Código de conduta

- Seja respeitoso em issues e PRs
- Use linguagem inclusiva
- Não há tolerância a discriminação ou assédio

### Processo de Pull Request

1. **Faça um fork do repositório** e crie uma branch a partir de `main`
2. **Crie uma branch de feature** (por exemplo `feat/<escopo>`)
3. **Implemente a mudança** seguindo este guia e o `AGENTS.md`
4. **Execute todos os quality gates aplicáveis** antes de submeter, com evidências reais
5. **Escreva uma mensagem de commit clara** seguindo Conventional Commits
6. **Suba o PR** usando o template do repositório

### Conventional Commits

```text
type(scope): description

# Types:
feat:     nova funcionalidade
fix:      correção de bug
docs:     documentação
style:    formatação
refactor: refatoração sem mudança de comportamento
perf:     melhoria de desempenho
test:     testes
chore:    manutenção/build

# Exemplo:
feat(raffle): add deferred-reveal feature flag
fix(quiz): handle timer expiry edge case
docs: update developer guide
```

### Modelo de branches

- **main**: implantável, branch protegida
- **feat/\***: branches de feature
- **fix/\***: correções de bug
- **release/\***: candidatos de release
- **chore/\***, **docs/\***: manutenção e documentação

### Revisão de código

PRs exigem revisão conforme a governança do repositório e o `CONTRIBUTING.md`. Mudanças arquiteturais e novos módulos exigem um ADR em `docs/decisions/`. Nunca publique, crie tag ou faça push a partir de uma alteração local não aprovada.
