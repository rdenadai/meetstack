---
id: upgrade-rollback-troubleshooting
title: "Upgrade e Rollback — v0.1.2 → v0.2.0"
description: "Guia de upgrade, rollback e troubleshooting do MeetStack v0.2.0."
category: infrastructure
order: 4
locale: pt-BR
slug: upgrade-rollback-troubleshooting
keywords: ["upgrade-rollback-troubleshooting", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/pt-BR/upgrade-rollback-troubleshooting.md
visibility: public
---

# Upgrade e Rollback — v0.1.2 → v0.2.0

Orientações de upgrade, rollback e troubleshooting do MeetStack `v0.2.0` (candidato homologado, publicação pendente).

## Upgrade de v0.1.2 para v0.2.0

Planeje uma janela de manutenção. O caminho validado usa um Recovery Bundle v2.0.0 pré-upgrade.

### Passo 1: Backup pré-upgrade

Interrompa escritas (pare a API ou pause o tráfego), crie um bundle para a stack alvo e verifique-o:

```bash
COMPOSE_PROJECT=meetstack POSTGRES_CONTAINER=meetstack-postgres \
S3_ENDPOINT=http://localhost:9000 S3_BUCKET=meetstack \
S3_ACCESS_KEY_ID=<access-key> S3_SECRET_ACCESS_KEY=<secret-key> \
CONFIRM_MAIN_STACK=sim make backup

BACKUP_BUNDLE=backups/<backupId> make backup-verify
```

Consulte [Persistência, Backup e Recuperação](?doc=persistence-backup-recovery) para variáveis e regras de segurança.

### Passo 2: Migrar estado local legado

Se a instalação anterior armazenava estado JSON fora do volume `meetstack_api_data`, migre-o com `scripts/migrate-local-state.ts` usando modo Docker (`SOURCE_CONTAINER`, `TARGET_STATE_VOLUME`) ou modo diretório (`LEGACY_STATE_DIR`, `TARGET_STATE_DIR`). Use `DRY_RUN=1` primeiro e defina `CONFIRM_MAIN_STACK=sim` apenas para a stack principal confirmada.

### Passo 3: Atualizar imagens e reiniciar

```bash
make docker-down            # para containers preservando volumes
# implante imagens v0.2.0 / reconstrua a partir do candidato v0.2.0
make docker-up
```

### Passo 4: Aplicar migrações de banco

Aplique as migrações Drizzle pelo mecanismo oficial com o `DATABASE_URL` alvo:

```bash
make db-migrate             # pnpm --filter @meetstack/core db:migrate
```

Migrações introduzidas na linha v0.2.0:

| Migração                                     | Descrição                                                                               |
| :------------------------------------------- | :-------------------------------------------------------------------------------------- |
| `0009_iam_identity.sql`                      | `users`, `auth_sessions`, `password_reset_tokens`, `iam_audit_logs`, `system_bootstrap` |
| `0010_rbac_permissions.sql`                  | `roles`, `permissions`, `role_permissions`, `user_roles` e seeds de sistema             |
| `0011_rbac_role_status_version.sql`          | `status`, `version`, `icon`, `color` de perfil e constraints                            |
| `0012_iam_username_and_password_changed.sql` | `username`, `username_normalized`, `password_changed_at` e backfill de username         |

Valores existentes de `users.role` são migrados para perfis RBAC sem conceder admin a usuários não-admin. Em upgrade de instância pré-IAM, conclua o Assistente de Configuração Inicial ou configure `MEETSTACK_BOOTSTRAP_TOKEN` e faça o bootstrap do primeiro administrador.

### Passo 5: Verificação pós-upgrade

```bash
make infra-status
make docker-smoke
```

Verifique:

- Web em `http://localhost:3000` e saúde da API em `http://localhost:3002/health` (portas padrão)
- Login com usuários IAM existentes ou assistente de configuração inicial
- Smoke checks de Live Presentations (telão/remoto), entrada por QR, quiz, sorteio, nuvem de palavras e mascot racer
- Feature flags e disponibilidade de módulos em Configurações / Module Manager
- Bundle de backup verificado e armazenado fora do host

## Rollback para v0.1.2

O rollback exige o backup pré-upgrade e as imagens anteriores. As migrações são aditivas, mas esta release não possui mecanismo automático de down-migration; restaure o bundle pré-upgrade em vez de reverter SQL manualmente.

1. Interrompa escritas na API e restaure o bundle verificado:

   ```bash
   BACKUP_BUNDLE=backups/<preUpgradeBackupId> \
   CONFIRM_LIVE_RESTORE=sim ALLOW_TARGET_OVERWRITE=1 \
   COMPOSE_PROJECT=meetstack POSTGRES_CONTAINER=meetstack-postgres \
   S3_ENDPOINT=http://localhost:9000 S3_BUCKET=meetstack \
   S3_ACCESS_KEY_ID=<access-key> S3_SECRET_ACCESS_KEY=<secret-key> \
   make restore
   ```

2. Implante as imagens / checkout da aplicação `v0.1.2` e reinicie com `make docker-down && make docker-up`.
3. Verifique com `make infra-status` e `make docker-smoke`.

## Troubleshooting

### Containers não iniciam

- Verifique se o arquivo de ambiente existe em `infra/.env` (`cp infra/.env.example infra/.env`).
- Verifique conflitos nas portas `WEB_PORT` (padrão 3000), `API_PORT` (padrão 3002) e `TUNNEL_METRICS_PORT` (padrão 2000): `ss -tlnp | grep -E "3000|3002|2000|5432|6379|9000"`.
- Revise logs com `make docker-logs` ou `docker compose logs <service>`.
- Nunca execute `make docker-clean-volumes` sem intenção de destruir os volumes persistentes.

### Erros de conexão com PostgreSQL

Na stack Compose base o PostgreSQL é interno à rede `meetstack-network` e não é publicado em porta do host. Teste dentro do container:

```bash
docker exec meetstack-postgres psql -U meetstack -d meetstack -c "\dt"
```

Confira `DATABASE_URL` e `DATABASE_MODE` em `infra/.env`; modos externos exigem URL alcançável e credenciais válidas.

### Erros de Storage/S3

- Confirme `STORAGE_MODE` (`off`, `local`, `external`) e variáveis `S3_*`.
- Para RustFS local, verifique se o container está saudável e alcançável a partir da API.
- Para storage externo, use endpoints HTTPS e credenciais válidas.
- Execute `make storage-smoke` quando o ambiente configurado alcançar o endpoint de storage.

### Problemas de autenticação ou RBAC

- Confirme que o bootstrap inicial foi concluído (`GET /api/auth/bootstrap/status`).
- Se `MEETSTACK_BOOTSTRAP_TOKEN` estiver configurado, o assistente exige esse token.
- Administradores podem revogar sessões e redefinir usuários no Admin Center; para recuperação local no host execute `pnpm admin:recover --email <email>` com `DATABASE_URL` definido e use o token impresso em `POST /api/auth/reset-password`.
- Verifique se o navegador envia o cabeçalho CSRF nas mutações privadas e se `CORS_ORIGIN`/`PUBLIC_URL` correspondem à URL de acesso.

### Recursos ao vivo não aparecem

- Verifique a disponibilidade do módulo em Configurações → Module Manager / Feature Flags (por exemplo, o CRM é Beta e desativado por padrão).
- Confirme que a API não possui migrações pendentes (`make db-migrate`).
- Limpe sessão/cache antigos do navegador, recarregue e verifique `/health` da API.

## Checklist pós-upgrade

- [ ] Backup pré-upgrade verificado (`make backup-verify`)
- [ ] Migrações `0009`–`0012` aplicadas
- [ ] Bootstrap do primeiro administrador concluído ou login existente validado
- [ ] `make infra-status` — containers saudáveis
- [ ] `make docker-smoke` — health checks de API/Web aprovados
- [ ] Módulos ao vivo e Module Manager/Feature Flags conferidos
- [ ] Backup armazenado fora do host
