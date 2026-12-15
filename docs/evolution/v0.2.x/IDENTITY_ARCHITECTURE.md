# Identity & Access Management Architecture — MeetStack v0.2.x

**Pacotes Alvo:** `@meetstack/contracts` (schemas Zod e tipos) + `@meetstack/core` (entidades, serviços IAM/RBAC, repositórios Drizzle PostgreSQL + fallback in-memory para testes) + `apps/api` (plugins/hooks de sessão, CSRF e rotas `/api/auth/*`, `/api/admin/users/*`, `/api/admin/roles/*`, `/api/admin/audit/*`) + `apps/web` (AuthContext, Sidebar Identity Footer e páginas de conta/administração).  
**Restrições Preservadas:** Self-hosted, local-first, sem provedor externo obrigatório de identidade (IdP), sem arquitetura paralela de persistência, Clean Architecture preservada.

---

## 1. Modelo de Dados (PostgreSQL + Drizzle ORM em `packages/core/src/db/schema.ts`)

| Tabela                  | Colunas Principais                                                                                                                                                                                                                                                    | Constraints & Índices                                                   | Papel                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `users`                 | `id` (uuid PK), `name` (text), `email` (text), `email_normalized` (text), `password_hash` (text), `avatar_key` (text nullable), `status` (`active` \| `disabled` \| `locked`), `must_change_password` (bool), `created_at`, `updated_at`, `last_login_at`             | `UNIQUE(email_normalized)`, `CHECK(status IN (...))`, `INDEX(status)`   | Fonte única de verdade de usuários                                                |
| `roles`                 | `id` (uuid PK), `slug` (text), `name` (text), `description` (text), `is_system` (bool), `created_at`, `updated_at`                                                                                                                                                    | `UNIQUE(slug)`                                                          | Roles padrão (`admin`, `organizer`, `host`, `moderator`, `viewer`) e customizadas |
| `permissions`           | `id` (uuid PK), `key` (text, ex: `quiz.manage`), `module` (text), `description` (text)                                                                                                                                                                                | `UNIQUE(key)`, `INDEX(module)`                                          | Catálogo granular `recurso.ação`                                                  |
| `role_permissions`      | `role_id` (FK → `roles.id` ON DELETE CASCADE), `permission_id` (FK → `permissions.id` ON DELETE CASCADE)                                                                                                                                                              | `PRIMARY KEY (role_id, permission_id)`                                  | Mapeamento M:N de permissões por role                                             |
| `user_roles`            | `id` (uuid PK), `user_id` (FK → `users.id` ON DELETE CASCADE), `role_id` (FK → `roles.id` ON DELETE RESTRICT), `scope_type` (`global` \| `workspace` \| `session`), `scope_id` (text nullable), `granted_by` (uuid nullable), `created_at`                            | `UNIQUE(user_id, role_id, scope_type, COALESCE(scope_id, ''))`          | Atribuição de roles com suporte a escopo                                          |
| `auth_sessions`         | `id` (uuid PK), `user_id` (FK → `users.id` ON DELETE CASCADE), `token_hash` (char(64) SHA-256), `csrf_secret` (text), `ip_address` (text), `user_agent` (text), `created_at`, `last_seen_at`, `expires_at`, `revoked_at` (nullable), `revoked_reason` (text nullable) | `UNIQUE(token_hash)`, `INDEX(user_id, revoked_at)`, `INDEX(expires_at)` | Sessões opacas revogáveis                                                         |
| `password_reset_tokens` | `id` (uuid PK), `user_id` (FK → `users.id` ON DELETE CASCADE), `token_hash` (char(64)), `issued_by` (`self_smtp` \| `admin_reset` \| `cli_recovery`), `expires_at`, `used_at` (nullable), `created_at`                                                                | `UNIQUE(token_hash)`, `INDEX(user_id)`                                  | Tokens de uso único e expiração curta                                             |
| `iam_audit_logs`        | `id` (uuid PK), `actor_user_id` (uuid nullable), `actor_role` (text), `action` (text), `target_type` (text), `target_id` (text nullable), `workspace_id` (text nullable), `ip_address` (text nullable), `metadata` (jsonb), `created_at`                              | `INDEX(created_at)`, `INDEX(actor_user_id)`, `INDEX(action)`            | Trilha append-only de eventos IAM/RBAC/admin                                      |
| `system_bootstrap`      | `id` (int PK `CHECK(id = 1)`), `completed_at` (timestamp), `initial_admin_user_id` (uuid FK → `users.id`)                                                                                                                                                             | Singleton row (`id = 1`)                                                | Garante bootstrap atômico único sem corrida                                       |

> **Fallback In-Memory:** Repositórios `InMemoryIdentityRepository` e `InMemoryAuthSessionRepository` serão fornecidos em `@meetstack/core` para preservar desenvolvimento/testes offline sem Docker (Princípio 4 do `AGENTS.md`). Redis permanece estritamente opcional para rate limiting de login/reset e cache de permissões com invalidação imediata.

---

## 2. Procedimento Seguro de Bootstrap (Primeiro Administrador)

1. **Zero credenciais padrão:** Nenhuma senha ou usuário `admin@localhost` é criado automaticamente no startup.
2. **Detecção de estado:** `GET /api/auth/bootstrap/status` retorna apenas `{ needsBootstrap: boolean }` (sem expor detalhes internos).
3. **Proteção contra sequestro na primeira exposição:**
   - Se a instância for iniciada com `MEETSTACK_BOOTSTRAP_TOKEN` configurado (ou gerado no startup em arquivo local com permissão `0600` fora de logs públicos quando `NODE_ENV=production` / exposição pública), o formulário `/setup` exige esse token de instalação para criar o primeiro `ADMIN`.
   - Em `localhost` puro (`127.0.0.1`), permite fluxo guiado com exibição explícita de aviso de segurança se não houver token configurado.
4. **Proteção contra corrida concorrente:** Criação executada em `db.transaction` inserindo a linha singleton `system_bootstrap (id = 1)` (`ON CONFLICT DO NOTHING`); se `rowCount === 0`, a requisição concorrente falha imediatamente com `409 Conflict`.
5. **Desativação permanente:** Após conclusão, `/api/auth/bootstrap` retorna sempre `403`/`404` e cadastro público irrestrito nunca é habilitado.

---

## 3. Recuperação de Senha (Dual-Mode: SMTP Opcional + Local Self-Hosted)

- **Modo A — Com SMTP configurado (`SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`):**
  1. `POST /api/auth/forgot-password` sempre responde `200 OK` com mensagem genérica idêntica (anti-enumeração + tempo normalizado + rate limit por IP e e-mail).
  2. Gera token CSPRNG (32 bytes), armazena apenas `SHA-256(token)` em `password_reset_tokens` com TTL de 30 minutos.
  3. `POST /api/auth/reset-password` valida hash + expiração + `used_at IS NULL` em transação, atualiza `password_hash` (Argon2id), marca `used_at`, **revoga todas as sessões ativas do usuário** e registra auditoria.
- **Modo B — Sem SMTP (Self-Hosted Local-First):**
  1. **Reset Administrativo:** Usuário com `users.manage` gera uma credencial temporária de uso único (exibida uma única vez na UI com cópia segura, validade curta, marcando `must_change_password = true`) e revoga sessões ativas do usuário alvo.
  2. **Recuperação do Administrador Local (CLI):** Script documentado `pnpm admin:recover --email <email>` executado exclusivamente no servidor/container com acesso ao banco/volume, gerando token temporário de uso único ou definindo nova senha com revogação de sessões. **Nenhum endpoint público de recuperação administrativa.**

---

## 4. Upload Seguro de Avatar

- Reutiliza `S3StorageAdapter` (RustFS/S3) existente com fallback local controlado.
- Validação obrigatória: MIME + **magic bytes reais** (PNG, JPEG, WebP apenas — proibido SVG/HTML/executáveis), limite `<= 2 MB`, re-encoding/strip de EXIF e dimensões máximas (ex: `512x512`).
- Servido com `Content-Type` explícito, `X-Content-Type-Options: nosniff` e `Content-Disposition: inline`.

---

## 5. Integração Frontend (Sidebar & 12 Páginas — Fase 1B.4)

- **Sidebar (`apps/web/src/components/Sidebar.tsx`):** `<SidebarIdentityFooter />` posicionado imediatamente acima do bloco de versão (que será unificado com `package.json`), suportando estado não autenticado (`Entrar`), estado autenticado (avatar/iniciais + nome + role + menu acessível por teclado), sidebar recolhida (apenas avatar com tooltip e menu), Dark/Light, PT-BR/EN e `prefers-reduced-motion`.
- **12 Páginas Planejadas:** Login (`/login`), Primeiro Acesso (`/setup`), Esqueci Minha Senha (`/forgot-password`), Redefinir Senha (`/reset-password`), Meu Perfil (`/account/profile`), Segurança da Conta (`/account/security`), Sessões Ativas (`/account/sessions`), Gerenciamento de Usuários (`/admin/users`), Gerenciamento de Roles (`/admin/roles`), Matriz/Editor de Permissões (`/admin/roles/:id/permissions`), Auditoria Administrativa (`/admin/audit`), Acesso Negado (`/forbidden`).
- **Autoridade Final:** A UI oculta/desabilita ações com base em `GET /api/auth/me` (permissões efetivas), mas o backend Fastify + Socket.IO permanece a única autoridade final.
