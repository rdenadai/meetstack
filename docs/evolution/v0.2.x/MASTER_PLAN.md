# Master Plan — MeetStack v0.2.x Foundation, Security, Identity & Stability Program

**Versão Base:** `v0.1.2` (commit `d5a9c505238ffadd5ac907e0ac35657b4b540f9e`, branch `main`)  
**Série Alvo:** `v0.2.0` → `v0.2.x`  
**Princípio de Governança:** Nenhuma fase de implementação inicia sem autorização expressa do mantenedor.

---

## 1. Visão Geral das Fases

| Fase     | Nome                                 | Escopo Central                                                                                                                                                                                                                                                                                          | Dependências | Agente Principal / Revisor                       | Status                               |
| -------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------ | ------------------------------------ |
| **1A**   | Discovery, Baseline & Security Audit | Baseline, checks, validação de findings, auditoria OWASP, inventário 226 rotas + sockets, STRIDE, IAM/Auth/RBAC design, plano de migração e UI                                                                                                                                                          | Nenhuma      | Antigravity + Claude + OpenCode (`FREE_ONLY`)    | **CONCLUÍDA (Aguardando aprovação)** |
| **1B.1** | Security Hardening                   | Redação de logs `[DEBUG1]`, fechamento de `pointer`/`blackout`/`poll_toggle` no Socket.IO, CSP/Helmet/CORS, SSRF por IP resolvido, limites de upload, Nginx non-root, `/health` 503, `publicDeck` sem slides futuros para plateia, `timingSafeEqual` em `quiz-routes.ts`                                | 1A aprovada  | Codex / Antigravity · Revisão: OpenCode + Claude | `PENDING_APPROVAL`                   |
| **1B.2** | Identity & Authentication            | Tabelas Drizzle (`users`, `auth_sessions`, `password_reset_tokens`, `audit_logs` estendido), Argon2id, sessões opacas revogáveis, cookies `HttpOnly`/`SameSite`, CSRF, bootstrap seguro primeiro admin (sem default creds), recuperação SMTP opcional + CLI local                                       | 1B.1         | Codex (backend) + Claude (revisão)               | `PENDING`                            |
| **1B.3** | RBAC & Permissions                   | Tabelas (`roles`, `permissions`, `role_permissions`, `user_roles`), catálogo `recurso.ação`, eliminação total de confiança em `x-user-role`/`x-workspace-id`/`x-internal-tester`, proteção HTTP (226 rotas) e Socket.IO, roles customizadas, proteção último admin, compatibilidade pública por QR Code | 1B.2         | Codex + Claude · Revisão: OpenCode               | `PENDING`                            |
| **1B.4** | Account Management & UI              | Área de identidade no rodapé da `Sidebar` (acima da versão unificada), páginas de login/bootstrap/recuperação/perfil/segurança/sessões/usuários/roles/auditoria/acesso negado, upload seguro de avatar, Dark/Light, PT-BR/EN, A11y + E2E                                                                | 1B.3         | Antigravity · Revisão: Claude + OpenCode         | `PENDING`                            |
| **1C**   | Persistence & Data Integrity         | Migração dos 7 arquivos `/tmp/meetstack-data/*.json` + sessões Word Cloud para PostgreSQL/Redis, volume de dados no Docker se necessário, constraints/transações, backup/restore testados, readiness/liveness                                                                                           | 1B.3         | Codex · Revisão: OpenCode                        | `PENDING`                            |
| **1D**   | Functional Bug Fixes                 | Correções confirmadas nos módulos existentes (Slidev clicks, PDF/PPTX, StageView reconciliação offline sem sobrescrita regressiva, Quiz histórico/timer/pódio, Word Cloud normalização/moderação, Mascot Racer Ready Check, Feature Flags, versionamento unificado)                                     | 1C           | Antigravity + Codex                              | `PENDING`                            |
| **1E**   | Reliability & Performance            | Testes de carga reais HTTP + Socket.IO (30, 100, 250, 500 conexões; stress 1000), rajadas, reconexão com jitter, fallback WebGL→Canvas 2D, separação clara de disponibilidade offline do palco vs interações online                                                                                     | 1D           | Antigravity + Codex                              | `PENDING`                            |
| **1F**   | Independent Homologation & Release   | Auditoria independente completa (Red Team, Security Review, Arquitetura, Migrations, Matriz RBAC positiva/negativa, E2E, Docker, docs PT-BR/EN) e preparação da release `v0.2.0`                                                                                                                        | 1E           | OpenCode + Claude + Antigravity                  | `PENDING`                            |

---

## 2. Plano de Integração da Área de Perfil na Sidebar (Fase 1B.4)

Baseado na inspeção direta de `apps/web/src/components/Sidebar.tsx`, `apps/web/src/App.tsx`, `apps/web/src/layouts/DashboardLayout.tsx` e `apps/web/src/components/Header.tsx`:

1. **Posição exata:** Em `Sidebar.tsx:245` (`<div className="p-3 border-t border-border">`), inserir o componente `<SidebarIdentityFooter />` **imediatamente acima** do indicador de versão.
2. **Correção de versão:** Substituir os literais hardcoded `v0.1.0 · Local` (`Sidebar.tsx:248`) e `v1.0` (`Sidebar.tsx:255`) pela versão real injetada em build/API (`__APP_VERSION__` ou `/health.version` sincronizado com `package.json`).
3. **Estado Não Autenticado:**
   - Sidebar expandida: botão com ícone circular (`UserCircle` / avatar neutro), texto localizado `Entrar` / `Sign in`, direcionando para `/login`.
   - Sidebar recolhida (`w-16`): apenas ícone circular com `title`/`aria-label` e foco visível (`focus-visible:ring-1 focus-visible:ring-ring`).
4. **Estado Autenticado:**
   - Avatar circular (`32px`, foto do storage S3/RustFS ou fallback com iniciais do nome + contraste WCAG AA).
   - Nome truncado + badge/descrição resumida da role principal (ex.: `Admin`, `Organizador`).
   - Popover/Dropdown acessível por teclado (`Escape`, `ArrowUp/Down`, `Tab`, `aria-haspopup="menu"`, `aria-expanded`) funcionando tanto na sidebar expandida quanto recolhida:
     - Meu perfil (`/account/profile`)
     - Segurança da conta (`/account/security`)
     - Alterar senha (`/account/security#password`)
     - Gerenciar usuários (`/admin/users` — visível apenas se `users.read` / `users.manage`)
     - Roles e permissões (`/admin/roles` — visível apenas se `roles.read` / `roles.manage`)
     - Auditoria administrativa (`/admin/audit` — visível apenas se `audit.read`)
     - Sair (`POST /api/auth/logout` com invalidação imediata da sessão server-side)
5. **Rotas Públicas Preservadas:** `/session/:code`, `/stage/:code`, `/raffle/:code`, `/sorteio/:code`, `/racer/*`, `/interactions/*`, `/quiz/join/*`, `/join/*` **nunca** exigem login de conta nem redirecionam participantes para `/login`.

---

## 3. Critérios de Aceite por Fase

- **1B.1:** Zero credenciais em logs; zero eventos Socket.IO privilegiados sem validação de host; CSP restrita e sem `unsafe-eval`/`frame-ancestors *` na origem principal; SSRF validando IP resolvido; `apps/web` rodando non-root; `/health` retornando `503` em `degraded`; `publicDeck` sem slides futuros para plateia; testes de regressão verdes.
- **1B.2:** Bootstrap cria primeiro `ADMIN` sem credenciais padrão e se bloqueia atomicamente; login/logout/expiração/revogação em PostgreSQL com Argon2id + cookie `HttpOnly`/`SameSite` + CSRF; recuperação por SMTP opcional + script CLI local documentado; zero tokens de longa duração em `localStorage`.
- **1B.3:** Zero leitura de `x-user-role`/`x-workspace-id`/`x-internal-tester` como autoridade; 100% das rotas administrativas/gestão e eventos Socket.IO privilegiados validados pelo motor RBAC central; roles customizadas funcionando; proteção de roles de sistema e último admin; participação pública via QR Code sem regressão.
- **1B.4:** Todas as 12 páginas implementadas + área de perfil na Sidebar (expandida, recolhida e mobile drawer); upload seguro de avatar; Dark/Light; PT-BR/EN; navegação por teclado e `prefers-reduced-motion`; suíte Playwright E2E verde.
- **1C:** Zero dependência de `/tmp/meetstack-data/*.json` em produção com Postgres; migração automática/idempotente de dados existentes; backup/restore testados em container recriado sem perda de dados.
- **1D:** Bugs funcionais confirmados corrigidos com testes de regressão, incluindo reconciliação offline do `StageView` preservando autoridade do host.
- **1E:** Relatórios reais de carga HTTP + Socket.IO (30/100/250/500 e stress 1000) com p50/p95/p99, CPU, RAM, event loop lag e reconexão; fallback WebGL→Canvas 2D validado.
- **1F:** Auditoria independente via Facade Code concluída com matriz de acesso positiva/negativa validada e todos os Quality Gates `QG-01`..`QG-30` em `PASS`.
