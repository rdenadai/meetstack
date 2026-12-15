# R4-F — Upgrade (`v0.1.2` → `v0.2.0`) & Rollback Funcional

## 1. Origem `v0.1.2`

- **Tag / Commit:** `v0.1.2` (`4df5454910de53169a51b0039cecd64daa7b8809`), exportado via `git archive` para `/tmp/meetstack-r4-v012`.
- **Schema de origem:** Migrations `0000..0004` (5 entries no journal), sem tabelas IAM/RBAC.
- **População sintética (`meetstack-r4-upgrade`, portas `3400`/`3402`/`55435`):** `sessions=2`, `presentations=1`, `raffle_sessions=1`, `participants=1`, `storage_files=1`, objeto `sessions/UPG123/file.txt` (SHA-256 `5635949b16d8f2e04cd5f2e41d946973f91203971b60b1e8c9b718b3baca549a`).

## 2. Upgrade e Compatibilidade

1. **Backup pré-upgrade:** `/tmp/meetstack-r4-evidence/upgrade-pre-backup/backup_1797287861465` (`backup` exit `0`, `backup-verify` exit `0`).
2. **Migrations `v0.2.0`:** Aplicadas `6..11` em `1.31s` (exit `0`). 100% dos registros legados preservados.
3. **Runtime & IAM Bootstrap:** `POST /api/auth/bootstrap` retornou `201` (1 admin criado), `POST /api/auth/login` `200`, `GET /api/auth/me` `200`, `GET /api/raffle/RFL123/public` `200`, `GET /api/storage/files/44444444-4444-4444-8444-444444444444` `200`.

## 3. Rollback Funcional Completo & Falha Controlada (Drill 5)

- **Restore & Schema:** `scripts/restore.ts` em destino limpo (`meetstack-r4-upgrade`) restaurou journal `1..5` (`5` migrations) e `0` tabelas IAM/RBAC da `v0.2.0` (`users`, `auth_sessions`, `roles`, `permissions`).
- **Inicialização e validação funcional da aplicação `v0.1.2` (`/tmp/meetstack-r4-evidence/v012-rollback-functional.json`):**
  - Imagem `meetstack-v012-rollback-api` construída a partir de `/tmp/meetstack-r4-v012/apps/api/Dockerfile` e iniciada na porta isolada `3403`.
  - `GET /health`: **HTTP 200**
  - `GET /api/raffle/RFL123/public`: **HTTP 200**
  - `GET /api/storage/files/44444444-4444-4444-8444-444444444444`: **HTTP 200**, SHA-256 exato `5635949b16d8f2e04cd5f2e41d946973f91203971b60b1e8c9b718b3baca549a` (`shaMatch: true`).
- **Drill 5 (Falha controlada de upgrade):** Tipo conflitante `quiz_status` causou falha esperada (`PG 42710`, exit `1`); rollback pelo bundle pré-upgrade restaurou o estado consistente em `<1s`.

## 4. Migração de Stores JSON Legados (`/tmp/meetstack-data` → `/app/feature-state`)

- **Cenário:** Instalações existentes (`v0.1.2` ou `v0.2.0` pré-`R4-DATA-005`) gravavam os 6 stores em `/tmp/meetstack-data/*.json`.
- **Procedimento:** `scripts/migrate-local-state.ts` executa migração segura, não destrutiva, idempotente, com validação `JSON.parse` + SHA-256 e bloqueio explícito de conflito (exit `2`, sem sobrescrita silenciosa).
- **Validação em Docker isolado (`meetstack-r4-mig-legacy` → `meetstack-r4-mig-api-data`):**
  - Run 1: `exit 0`, 6/6 `migrated`, SHA-256 verificado, origem preservada.
  - Run 2 (idempotência): `exit 0`, 6/6 `already_migrated`.
  - Permissões no volume destino: `1001:1001`, diretório `0700`, arquivos `0600`.
  - Drill de conflito (`quizzes.json` alterado no destino): `exit 2` (`conflict`), arquivo destino preservado sem sobrescrita.
