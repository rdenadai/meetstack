---
id: workspace-iam-rbac
title: "Workspace IAM and RBAC"
description: "Authentication, authorization and role management guide for MeetStack."
category: administration
order: 1
locale: en
slug: workspace-iam-rbac
keywords: ["workspace-iam-rbac", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/en/workspace-iam-rbac.md
visibility: public
---

# Workspace IAM and RBAC

Authentication, dynamic authorization, and role management in MeetStack.

## Session Authentication

- Login accepts **username or e-mail** plus password via `POST /api/auth/login` or the sign-in dialog.
- Successful login creates a server-side session and sets the `meetstack_session` cookie (`__Host-meetstack_session` over HTTPS) with `HttpOnly` and `SameSite=Lax`.
- Session lifetime is bounded by idle (24 hours default) and absolute (7 days default) expiration; active sessions can be revoked by administrators.
- Private state-changing requests require the CSRF token returned as `csrfToken` and sent in the `x-csrf-token` header.
- Passwords follow the configured policy (minimum 12 characters). Users flagged with `mustChangePassword` are restricted to password-change and allowlisted endpoints until updated.

## First Administrator Bootstrap

On a fresh instance, the **Initial Setup Wizard** creates the first administrator through `POST /api/auth/bootstrap`:

- Fields: name, e-mail, optional username, password, and optional `bootstrapToken` (`BootstrapInputSchema`).
- The endpoint succeeds only once and is rate-limited.
- When `MEETSTACK_BOOTSTRAP_TOKEN` is configured, the matching token is required; remote/proxied bootstrap without a configured token is rejected.
- `GET /api/auth/bootstrap/status` reports `needsBootstrap` and `requiresToken`.
- No default administrator or password is created automatically.

## Local Administrator Recovery

If all administrators are locked out on a host with database access, run the local recovery CLI:

```bash
pnpm admin:recover --email <administrator-email>
```

It requires `DATABASE_URL`, revokes active sessions for the account, and prints a single-use reset token. Use that token with `POST /api/auth/reset-password` to set a new password. The CLI is host-local and never exposed over HTTP. Password recovery also supports `POST /api/auth/forgot-password` when SMTP is configured.

## Dynamic RBAC

MeetStack ships a Permission Registry consumed by API guards, realtime namespace checks, and the UI. System roles are seeded with the following scopes:

| Role          | Scope     | Summary                                                             |
| :------------ | :-------- | :------------------------------------------------------------------ |
| **admin**     | Global    | All permissions, including IAM, roles, settings, modules, and audit |
| **organizer** | Workspace | Creates/operates event activities and exports results               |
| **host**      | Session   | Operates presentations, quizzes, raffles, and mascot races          |
| **moderator** | Session   | Moderates Q&A/word clouds and manages raffle registrations          |
| **viewer**    | Workspace | Read-only presentations and result exports                          |

Administrators can create, update, disable, and delete **custom roles** and assign multiple roles to users. Role templates (`mc`, `presenter`, `volunteer`, `moderator`, `tech-operator`) are available in the Admin Center. Safety rules protect system roles, prevent delegation of permissions the actor does not hold, preserve essential admin permissions, and block removal or demotion of the last active administrator.

## Migrations

| Migration                                    | Purpose                                                                                         |
| :------------------------------------------- | :---------------------------------------------------------------------------------------------- |
| `0009_iam_identity.sql`                      | Creates `users`, `auth_sessions`, `password_reset_tokens`, `iam_audit_logs`, `system_bootstrap` |
| `0010_rbac_permissions.sql`                  | Creates `roles`, `permissions`, `role_permissions`, `user_roles`, and seeds system data         |
| `0011_rbac_role_status_version.sql`          | Adds role `status`, `version`, `icon`, `color` and constraints                                  |
| `0012_iam_username_and_password_changed.sql` | Adds `username`, `username_normalized`, `password_changed_at` and backfills usernames           |

Apply migrations with `make db-migrate` (or `pnpm --filter @meetstack/core db:migrate`).

## Administration UI

The **Admin Center** provides Users, Roles & Permission Matrix, institutional visual identity, Module Manager, infrastructure, data/recovery, and audit views. See [Settings and Themes](?doc=settings-modules-themes) for details.

## i18n Settings

The interface supports `pt-BR` and `en`. Language and personal preferences are stored through the settings registry and are independent from IAM permissions.
