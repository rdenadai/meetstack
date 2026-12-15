# ADR — Estratégia de Autorização e RBAC (MeetStack v0.2.x)

**Status:** Proposto (Fase 1A — pronto para implementação na Fase `1B.3` após aprovação)  
**Contexto:** A auditoria confirmou que `feature-guard.ts:23-39`, `realtime.ts:45`, `crm-routes.ts:22`, `quiz-routes.ts` e `word-cloud-routes.ts` confiam em headers controlados pelo cliente (`x-user-role`, `x-workspace-id`, `x-internal-tester`) ou não aplicam autenticação alguma (`F-002`, `F-003`, `F-004`, `F-005`).

---

## Decisão

Implementar um **Motor de Autorização Centralizado (`AuthorizationService`)** em `@meetstack/core`, baseado em **RBAC granular (`recurso.ação`) com avaliação contextual** (identidade autenticada, permissões efetivas, escopo/workspace, recurso, sessão, ownership e status da conta), aplicado uniformemente em **Fastify (REST)** e **Socket.IO (Realtime)**.

### Regras Inegociáveis

1. **Zero Confiança em Headers de Cliente:**
   - Remover completamente a leitura de `x-user-role`, `x-user-id`, `x-workspace-id` e `x-internal-tester` como prova de identidade/autorização em `feature-guard.ts`, `realtime.ts` e rotas de módulos.
   - Toda decisão de acesso usa `request.auth` (populado pelo plugin de sessão server-side) ou `socket.data.auth` (populado e validado no handshake Socket.IO).
2. **Sem Verificações Hardcoded de Role Espalhadas pelos Módulos:**
   - Módulos nunca fazem `if (user.role === "ADMIN")`; eles declaram a permissão necessária (ex: `requirePermission("quiz.manage")`, `requirePermission("presentations.operate", { sessionCode })`).
3. **Avaliação Contextual Completa:**
   - `authorize({ principal, permission, workspaceId, resourceOwnerId, sessionCode })` verifica nesta ordem:
     1. Conta autenticada e `status === "active"` (contas `disabled`/`locked` são negadas imediatamente).
     2. Feature flag / kill switch ativo (via `FeatureAccessService` usando o principal autenticado).
     3. Permissão presente nas roles efetivas do usuário para o escopo (`global` ou `workspace`/`session`) OU `hostToken` válido e escopado àquela sessão específica (para operações de palco/remoto).
     4. Ownership/escopo quando aplicável (ex: `ORGANIZER` opera recursos do seu escopo/sessão sem acesso administrativo global).
4. **Roles Personalizadas e Proteção de Privilégios:**
   - Administradores com `roles.manage` podem criar/editar/duplicar/excluir roles personalizadas selecionando permissões do catálogo oficial.
   - **Proteção de Roles de Sistema:** `ADMIN`, `ORGANIZER`, `HOST`, `MODERATOR`, `VIEWER` têm `is_system = true` — não podem ser excluídas nem renomeadas em seu slug; a role `ADMIN` não pode ter permissões essenciais (`users.manage`, `roles.manage`) removidas.
   - **Anti-Escalação de Privilégios:** Nenhum usuário pode atribuir a si ou a terceiros (nem incluir em role customizada) uma permissão que ele próprio não possua.
   - **Proteção do Último Administrador:** Transação serializada impede remover a role `ADMIN`, desativar ou excluir o último usuário `ADMIN` ativo do sistema.
5. **Revalidação e Revogação em Tempo Real:**
   - Alterar roles/permissões ou desativar um usuário invalida o cache de permissões imediatamente e desconecta/revalida sockets privilegiados ativos.
6. **Preservação Integral da Participação Pública:**
   - Participantes que acessam via QR Code (`/session/:code`, `/quiz/join/:code`, `/interactions/wc/:code`, `/racer/join/:code`, `/raffle/:code`) operam com **identidade de sessão pública limitada** (anônima ou nickname/participantId efêmero), sem redirecionamento para `/login`, restritos exclusivamente às ações públicas de sua sessão.

---

## Consequências

- Elimina integralmente `F-002`, `F-003`, `F-004`, `F-005` e `F-016`.
- Prepara o MeetStack para evolução multi-workspace futura sem reescrever permissões.
