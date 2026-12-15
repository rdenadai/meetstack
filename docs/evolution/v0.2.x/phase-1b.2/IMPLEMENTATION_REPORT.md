# Implementation Report — Fase 1B.2: Identity & Authentication (MeetStack v0.2.x)

**Data:** 2026-12-11  
**Commit Base:** `d5a9c505238ffadd5ac907e0ac35657b4b540f9e` (`main`)  
**Orquestrador / Implementador:** Antigravity (`a1@wal-desktop`, Gemini 4 Neon Medium)  
**Auditoria Independente (Facade Code):** Bit-OpenCode (`a5@wal-desktop`, OpenCode `FREE_ONLY` — `Muse Ember 1.1 Free Default`, read-only, `$0.00`)

---

## 1. Fase 1B.2.0 — Remediação Pontual das Ressalvas da Fase 1B.1

| Item                                                    | Correção Implementada                                                                                                                                                                                                                                                               |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **F-009 (DNS Rebinding / TOCTOU + Teredo + Max Bytes)** | `apps/api/src/security/ssrf-guard.ts`: `resolveAndValidatePublicUrl` retorna o IP público validado e `pinnedHttpsRequest` força `lookup` customizado para o IP pinado (eliminando TOCTOU), bloqueia Teredo (`2001::/32`) e aplica teto de 15 MB contra OOM.                         |
| **F-010 (Consistência ZIP & Extração)**                 | `apps/api/src/security/zip-guard.ts`: validação estrita `entries.length === totalEntries` e `offset === endOffset`, rejeição de ZIP64 e backslashes (`\`), e verificação real de número de arquivos e bytes extraídos em disco em `assertExtractedTreeSafe`.                        |
| **F-006 (Isolamento Direto com Cookies de Auth)**       | `apps/api/src/presentation-import-routes.ts`: respostas HTML do runtime Slidev agora enviam `Content-Security-Policy: sandbox allow-scripts; ...`, forçando origem opaca `null` mesmo quando abertas diretamente em uma aba fora do iframe (protegendo os novos cookies de sessão). |
| **F-018 (Rate Limiting atrás de Proxy/NAT)**            | `apps/api/src/server.ts`: `trustProxy` configurado para proxies privados/loopback (`127.0.0.1`, `::1`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), mantendo limite NAT-safe de 1200 req/min.                                                                                  |
| **Pointer Duplicado & StageView Poll**                  | `apps/api/src/realtime.ts`: removido listener duplicado de `presentation:pointer` (recalibrado para 300/10s); `StageView.tsx`: `togglePoll` usa `hostToken` do `localStorage` via HTTP autenticado sem bypass de segurança.                                                         |
| **Escopo do ESLint**                                    | `eslint.config.js`: adicionados `.agents/**`, `.claude/**` e `.github/skills/**` em `ignores` (sem ocultar nenhum código do MeetStack) — `pnpm lint` passou com `0 errors`.                                                                                                         |

---

## 2. Fases 1B.2.1 a 1B.2.5 — Identity & Authentication

### 2.1. Modelo de Dados & Migration (`1B.2.1`)

- **Contratos:** `packages/contracts/src/iam.ts` (schemas Zod para `PublicUser`, `AuthSessionInfo`, bootstrap, login, profile, admin CRUD e reset).
- **Schema Drizzle:** `packages/core/src/db/schema.ts` — tabelas `users`, `auth_sessions`, `password_reset_tokens`, `iam_audit_logs`, `system_bootstrap`.
- **Migration Aditiva Versionada:** `packages/core/drizzle/0009_iam_identity.sql`, registrada em `packages/core/drizzle/meta/_journal.json` (junto com `0005`–`0008`) e validada do zero em PostgreSQL 16 via migrador real `drizzle-orm/node-postgres/migrator`.
- **Repositórios:** `PostgresIdentityRepository` (transações atômicas reais) e `InMemoryIdentityRepository` (exclusivo para dev/testes; em `NODE_ENV=production` sem DB, a API opera estritamente **fail-closed** com HTTP `503`).

### 2.2. Bootstrap do Primeiro Administrador (`1B.2.2`)

- Zero credenciais padrão e zero cadastro público irrestrito.
- `GET /api/auth/bootstrap/status` → `{ needsBootstrap, requiresToken }`.
- `POST /api/auth/bootstrap` → rate-limited (5/15min), exige `MEETSTACK_BOOTSTRAP_TOKEN` quando configurado ou quando acessado remotamente/via proxy; execução atômica via `system_bootstrap (id = 1) ON CONFLICT DO NOTHING` (`409 Conflict` em corrida concorrente ou após conclusão).

### 2.3. Autenticação, Sessões Opacas & CSRF (`1B.2.3`)

- **Argon2id:** `packages/core/src/iam/password.ts` (`memoryCost: 19456`, `timeCost: 2`, `parallelism: 1`, política >= 12 chars, rejeição de senhas triviais, equalização de tempo via `verifyDummyPassword`).
- **Sessões Opacas:** CSPRNG 32 bytes, armazenamento apenas de `SHA-256(token)`, cookie `HttpOnly`, `SameSite=Lax`, `Secure` + prefixo `__Host-` + HSTS em HTTPS; rotação obrigatória no login e na troca de senha (anti session fixation).
- **CSRF:** `apps/api/src/auth-middleware.ts` — validação obrigatória de `X-CSRF-Token` (timing-safe contra `csrfSecret` da sessão) e `Origin` em métodos mutáveis autenticados por cookie (inclusive em `requireAdmin` de `admin-auth.ts`).
- **Endpoints:** `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/change-password`, `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:sessionId`, `DELETE /api/auth/sessions`, `PATCH /api/auth/profile`.

### 2.4. Gestão de Usuários Admin (`1B.2.4`)

- Endpoints protegidos exclusivamente para admin (`request.auth.role === "admin"` + CSRF, ou `MEETSTACK_ADMIN_TOKEN` transitório até `1B.3`):
  - `POST /api/admin/users`, `GET /api/admin/users`, `GET /api/admin/users/:id`, `PATCH /api/admin/users/:id`, `POST /api/admin/users/:id/activate`, `POST /api/admin/users/:id/disable`, `POST /api/admin/users/:id/reset-password`, `DELETE /api/admin/users/:id/sessions`.
- Proteção contra desativação/rebaixamento do último administrador ativo (`409 LAST_ADMIN_PROTECTED`) e revogação imediata de sessões ao desativar conta.

### 2.5. Recuperação de Senha Dual-Mode (`1B.2.5`)

- **Com SMTP:** `packages/core/src/iam/smtp-mailer.ts` (`SmtpPasswordResetMailer` com `nodemailer`, timeouts estritos, erros sanitizados, conectado em `apps/api/src/index.ts` quando `SMTP_HOST`/`SMTP_PORT`/`SMTP_FROM` estão definidos). `POST /api/auth/forgot-password` retorna mensagem genérica anti-enumeração e constrói links apenas com URL confiável configurada no servidor (nunca `Host` header).
- **Consumo Atômico:** `POST /api/auth/reset-password` invalida tokens anteriores ao criar novos e consome token atomicamente em transação (`used_at IS NULL AND expires_at > NOW()`), revogando todas as sessões ativas do usuário.
- **Sem SMTP:** reset administrativo (`POST /api/admin/users/:id/reset-password`) + CLI local autorizada `pnpm admin:recover --email <email>` (`scripts/admin-recover.mjs`, sem endpoint público).

---

## 3. Compatibilidade com Autenticação Legada (`MEETSTACK_ADMIN_TOKEN` e `hostToken`)

- **Consumidores inventariados de `MEETSTACK_ADMIN_TOKEN`:** `admin-auth.ts` (`feature-routes.ts`, `module-settings-routes.ts`, `settings-routes.ts`), `presentation-routes.ts` (`/metrics`), `quiz-routes.ts` (`recover`/`force-close`), `auth-routes.ts` (compatibilidade transitória).
- `requireAdmin` já aceita sessão IAM `admin` (com CSRF) com prioridade sobre `MEETSTACK_ADMIN_TOKEN`. Remoção definitiva de `MEETSTACK_ADMIN_TOKEN` permanece vinculada à conclusão do RBAC na Fase `1B.3` (`F-011` permanece `PARTIAL` até `1B.3`).
- `hostToken` preservado e escopado por sessão; participação pública por QR Code 100% preservada sem login.
