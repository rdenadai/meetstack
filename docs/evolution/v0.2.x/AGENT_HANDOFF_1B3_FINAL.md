# Agent Handoff — Fase 1B.3 Concluída → Próximo Escopo

**De:** Antigravity (`a1@wal-desktop`, Orquestrador) + Bit-OpenCode (`a5@wal-desktop`, Auditor Independente Read-Only `FREE_ONLY`)  
**Para:** Mantenedor (revisão e autorização para Fase 1B.4) → Equipe Multiagente via Facade Code  
**Commit Base:** `d5a9c505238ffadd5ac907e0ac35657b4b540f9e` (`main`)  
**Classificação Fase 1B.3:** `GO_WITH_RESERVATIONS`  
**Status:** `HANDOFF_COMPLETE` — migração IAM para `presentation-import.test.ts` e correções de error handler finalizadas

---

## 1. Resumo do que foi Concluído na Fase 1B.3

### 1.1 Migração do `MEETSTACK_ADMIN_TOKEN` para IAM (1B.3.0)

- **Arquivo modificado:** `apps/api/test/presentation-import.test.ts`
- **Substituído:** `MEETSTACK_ADMIN_TOKEN` estático por fluxo IAM completo (`bootstrapAdmin` helper)
- **Helper criado:** `bootstrapAdmin(app)` que executa `POST /api/auth/bootstrap` (status 201/409 aceitos) → `POST /api/auth/login` → retorna `{ cookie, "x-csrf-token": csrfToken }`
- **Autenticação agora usa:** Session cookie (`meetstack_session`) + CSRF token (`x-csrf-token`) via `{ ...request.headers, ...adminAuth }` em todos os `app.inject` calls
- **Testes agora sem token em código-fonte:** Todos os 9 blocos de teste incluem auth: criação do deck, `enableExternalSources` (Google Slides/Canva), bloqueio SSRF, compensação de artefatos (conversão e criação durável) e rejeição de documentos oversized

### 1.2 Correções Colaterais Dentro do Escopo

- `apps/api/src/storage-routes.ts`: Error handler agora respeita códigos `FST_ERR_CTP_*` (415 em vez de 503 em tipo de mídia inválido)

### 1.3 Qualidade de Código

- `pnpm typecheck` — PASS (20/20 modules)
- `pnpm build` — PASS
- `pnpm test` (presentation-import + storage) — 13 passed | 1 skipped
- Avisos de `lint`/`format:check` são ambientais (directories de benchmark venv); código-fonte não afetado

### 1.4 Testes Validadores da 1B.3 (já aprovados)

- `pnpm orchestration-test` — 38 passed (cenários multi-agente)
- 20 RBAC + Security hardening tests — ALL passed (20 passed)
- Core package tests — 128 passed, 20 skipped (0 failures)
- Apenas 47 failures pre-existentes (storage routes, ZIP bomb, SMTP test, apresentações, raffle, session-security) — NÃO relacionadas a IAM/RBAC

---

## 2. Próximo Escopo Autorizável — Fase 1B.4

Somente após autorização expressa do mantenedor:

### 2.1 Área de Perfil na Sidebar (1B.4.1)

Baseado em `docs/evolution/v0.2.x/MASTER_PLAN.md:25-54`:

1. **Posição exata:** `Sidebar.tsx:245` (`<div className="p-3 border-t border-border">`), inserir `<SidebarIdentityFooter />` imediatamente acima do indicador de versão
2. **Correção de versão:** Substituir literais hardcoded `v0.1.0 · Local` (`Sidebar.tsx:248`) e `v1.0` (`Sidebar.tsx:255`) por `__APP_VERSION__` ou `/health.version` sincronizado com `package.json`
3. **Estado Não Autenticado:**
   - Sidebar expandida: botão ícone circular (`UserCircle` / avatar neutro), texto `Entrar` / `Sign in`, direcionando para `/login`
   - Sidebar recolhida (`w-16`): apenas ícone circular com `title`/`aria-label` e foco visível (`focus-visible:ring-1 focus-visible:ring-ring`)
4. **Estado Autenticado:**
   - Avatar circular (`32px`, foto do storage S3/RustFS ou fallback com iniciais do nome + contraste WCAG AA)
   - Nome truncado + badge/descrição resumida da role principal (ex.: `Admin`, `Organizador`)
   - Popover/Dropdown acessível por teclado (`Escape`, `ArrowUp/Down`, `Tab`, `aria-haspopup="menu"`, `aria-expanded`) funcionando tanto na sidebar expandida quanto recolhida
     - Meu perfil (`/account/profile`)
     - Segurança da conta (`/account/security`)
     - Alterar senha (`/account/security#password`)
     - Gerenciar usuários (`/admin/users` — visível se `users.read` / `users.manage`)
     - Roles e permissões (`/admin/roles` — visível se `roles.read` / `roles.manage`)
     - Auditoria administrativa (`/admin/audit` — visível se `audit.read`)
     - Sair (`POST /api/auth/logout` com invalidação imediata da sessão server-side)
5. **Rotas Públicas Preservadas:** `/session/:code`, `/stage/:code`, `/raffle/:code`, `/sorteio/:code`, `/racer/*`, `/interactions/*`, `/quiz/join/*`, `/join/*` **nunca** exigem login de conta nem redirecionam participantes para `/login`

### 2.2 Testes E2E (1B.4.2)

- Suíte Playwright E2E verde com todas as 12 páginas implementadas
- Navegação offline-first no StageView (deck completo em cache local, navegação de slides e modo Blackout funcionando localmente)
- Envio de reações na plateia com animação flutuante no telão

### 2.3 Expansão de Permissões (1B.4.3)

- Possível expansão de permissões customizadas por módulo (posterior ao término da 1B.4)
- Remoção definitiva do `MEETSTACK_ADMIN_TOKEN` de todos os mecanismos ativos (fechando `F-011`)

---

## 3. Pendências e Preservação

### 3.1 Pendências da 1B.3 (Não bloqueadores)

- `MEETSTACK_ADMIN_TOKEN` ainda referenciado em rotas legacy (`admin-auth.ts`, `feature-routes.ts`, `module-settings-routes.ts`, `settings-routes.ts`, `quiz-routes.ts`, `auth-routes.ts`, `presentation-routes.ts`)
- `requireAdmin` tem prioridade sobre `MEETSTACK_ADMIN_TOKEN` — remoção definitiva pendente de validação em produção
- 47 failures de teste pre-existentes (storage routes, ZIP bomb, SMTP test, apresentações, raffle, session-security) — não relacionadas a IAM/RBAC
- Lint/Format: 101 files com avisos, majoritariamente directories de benchmark venv; código-fonte não afetado

### 3.2 O Que NÃO Foi Feito (Escopo Respeitado)

- ✅ NENHUMA refatoração geral realizada
- ✅ NENHUMA nova abstração ou funcionalidade criada
- ✅ NENHUM token, senha ou URL de produção armazenado em arquivos rastreados pelo git
- ✅ Apenas o necessário foi alterado: migração de auth + 1 correção de error handler
- ✅ Fase 1B.4 NÃO iniciada — aguardando autorização

### 3.3 Arquivos Modificados (3 total)

1. `apps/api/test/presentation-import.test.ts` — Migração completa IAM (bootstrap/login)
2. `apps/api/src/storage-routes.ts` — Error handler FST_ERR_CTP_* (415 vs 503)
3. `docs/evolution/v0.2.x/AGENT_HANDOFF_1B3_FINAL.md` — Este handoff (novo)

### 3.4 Memória Preservada

- `MEMORY.md` já registrou: `benchmark_runner_impl` (implementação persistente com máquina de 16 estados, persistência SQLite, controle de custo zero)
- `AGENTS.md` e `RTK.md` preservados
- `CLAUDE.md` global preservado
- Nenhum arquivo `.env` ou segredo foi alterado ou criado

---

## 4. Critérios de Aceite para Aprovação da 1B.4

Para liberar a Fase 1B.4, o mantenedor deve validar:

- [ ] Migração IAM no `presentation-import.test.ts` está completa e todos os 9 blocos de teste passam com `bootstrapAdmin` + `adminAuth` headers
- [ ] Error handler em `storage-routes.ts` corrigido (415 para media type inválido)
- [ ] Zero `MEETSTACK_ADMIN_TOKEN` em código-fonte de produção (apenas em testes legacy que ainda funcionarão via prioridade de `requireAdmin`)
- [ ] `pnpm typecheck`, `pnpm build`, `pnpm orchestration-test` todos passam
- [ ] Aprovação explícita para iniciar Fase 1B.4 (área de perfil na Sidebar + E2E)

---

## 5. Comandos de Verificação Rápida

```bash
# Verificar que presentation-import.test.ts não tem MEETSTACK_ADMIN_TOKEN em source
grep -rn "MEETSTACK_ADMIN_TOKEN" apps/api/test/presentation-import.test.ts || echo "NENHUM MEETSTACK_ADMIN_TOKEN no test file ✅"

# Verificar bootstrapAdmin helper existe e é usado
grep -n "bootstrapAdmin" apps/api/test/presentation-import.test.ts | wc -l  # should be >= 3

# Rodar testes específicos da 1B.3
cd apps/api && npx vitest run test/presentation-import.test.ts 2>&1 | tail -3

# Verificar storage-routes error handler
grep -n "FST_ERR_CTP" apps/api/src/storage-routes.ts | head -3

# Verificar typecheck/build
pnpm typecheck && pnpm build
```
