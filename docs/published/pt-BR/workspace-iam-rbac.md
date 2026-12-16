---
id: workspace-iam-rbac
title: "Workspace IAM e RBAC"
description: "Guia de autenticação, autorização e gerenciamento de funções no MeetStack."
category: administration
order: 1
locale: pt-BR
slug: workspace-iam-rbac
keywords: ["workspace-iam-rbac", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/pt-BR/workspace-iam-rbac.md
visibility: public
---

# Workspace IAM e RBAC

Autenticação, autorização dinâmica e gerenciamento de funções no MeetStack.

## Autenticação de sessão

- O login aceita **usuário ou e-mail** e senha via `POST /api/auth/login` ou diálogo de entrada.
- O login cria uma sessão no servidor e define o cookie `meetstack_session` (`__Host-meetstack_session` em HTTPS) com `HttpOnly` e `SameSite=Lax`.
- A sessão é limitada por inatividade (24 horas por padrão) e por expiração absoluta (7 dias por padrão); sessões ativas podem ser revogadas por administradores.
- Requisições privadas que alteram estado exigem o token CSRF retornado como `csrfToken` no cabeçalho `x-csrf-token`.
- Senhas seguem a política configurada (mínimo de 12 caracteres). Usuários com `mustChangePassword` ficam restritos à troca de senha e endpoints permitidos até atualizarem a senha.

## Bootstrap do primeiro administrador

Em uma instância nova, o **Assistente de Configuração Inicial** cria o primeiro administrador via `POST /api/auth/bootstrap`:

- Campos: nome, e-mail, usuário opcional, senha e `bootstrapToken` opcional (`BootstrapInputSchema`).
- O endpoint só pode ser concluído uma vez e possui rate limiting.
- Quando `MEETSTACK_BOOTSTRAP_TOKEN` está configurado, o token correspondente é obrigatório; bootstrap remoto/proxied sem token configurado é rejeitado.
- `GET /api/auth/bootstrap/status` informa `needsBootstrap` e `requiresToken`.
- Nenhum administrador ou senha padrão é criado automaticamente.

## Recuperação local de administrador

Se todos os administradores ficarem bloqueados em um host com acesso ao banco, execute a CLI local de recuperação:

```bash
pnpm admin:recover --email <email-do-administrador>
```

Ela exige `DATABASE_URL`, revoga as sessões ativas da conta e exibe um token de redefinição de uso único. Use o token em `POST /api/auth/reset-password` para definir uma nova senha. A CLI roda somente no host e nunca é exposta por HTTP. A recuperação por e-mail também é suportada via `POST /api/auth/forgot-password` quando o SMTP está configurado.

## RBAC dinâmico

O MeetStack possui um Registro de Permissões consumido pelos guards da API, verificações de namespaces realtime e UI. Os perfis de sistema são semeados com os seguintes escopos:

| Função        | Escopo    | Resumo                                                                         |
| :------------ | :-------- | :----------------------------------------------------------------------------- |
| **admin**     | Global    | Todas as permissões, incluindo IAM, perfis, configurações, módulos e auditoria |
| **organizer** | Workspace | Cria/opera atividades do evento e exporta resultados                           |
| **host**      | Sessão    | Opera apresentações, quizzes, sorteios e corridas de mascotes                  |
| **moderator** | Sessão    | Modera Q&A/nuvens de palavras e gerencia inscrições de sorteios                |
| **viewer**    | Workspace | Apresentações e exportações de resultados somente leitura                      |

Administradores podem criar, editar, desativar e excluir **perfis personalizados** e atribuir múltiplos perfis a usuários. Templates (`mc`, `presenter`, `volunteer`, `moderator`, `tech-operator`) estão disponíveis no Admin Center. Regras de segurança protegem perfis de sistema, impedem delegar permissões que o ator não possui, preservam permissões essenciais de administrador e bloqueiam a remoção ou rebaixamento do último administrador ativo.

## Migrações

| Migração                                     | Finalidade                                                                                   |
| :------------------------------------------- | :------------------------------------------------------------------------------------------- |
| `0009_iam_identity.sql`                      | Cria `users`, `auth_sessions`, `password_reset_tokens`, `iam_audit_logs`, `system_bootstrap` |
| `0010_rbac_permissions.sql`                  | Cria `roles`, `permissions`, `role_permissions`, `user_roles` e semeia dados de sistema      |
| `0011_rbac_role_status_version.sql`          | Adiciona `status`, `version`, `icon`, `color` de perfil e constraints                        |
| `0012_iam_username_and_password_changed.sql` | Adiciona `username`, `username_normalized`, `password_changed_at` e preenche usernames       |

Aplique migrações com `make db-migrate` (ou `pnpm --filter @meetstack/core db:migrate`).

## Interface administrativa

O **Admin Center** oferece visões de Usuários, Perfis e Matriz de Permissões, identidade visual institucional, Module Manager, infraestrutura, dados/recuperação e auditoria. Consulte [Configurações e Temas](?doc=settings-modules-themes) para detalhes.

## Configurações de i18n

A interface suporta `pt-BR` e `en`. Idioma e preferências pessoais são armazenados pelo registro de configurações, independentes das permissões IAM.
