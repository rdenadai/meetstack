---
id: persistence-backup-recovery
title: "Persistência, Backup e Recuperação"
description: "Guia de durabilidade de dados, backup e procedimentos de recuperação do MeetStack."
category: infrastructure
order: 3
locale: pt-BR
slug: persistence-backup-recovery
keywords: ["persistence-backup-recovery", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/pt-BR/persistence-backup-recovery.md
visibility: public
---

# Persistência, Backup e Recuperação

Guia de durabilidade de dados, Recovery Bundle v2.0.0 e procedimentos de restauração do MeetStack.

## Camadas de dados duráveis

O MeetStack persiste estado em três camadas:

1. **PostgreSQL 16** — dados de IAM/RBAC, CRM, sessões, quizzes, nuvens de palavras, gerenciamento de módulos, configurações e auditoria via migrações Drizzle ORM.
2. **Object storage (RustFS local ou S3 externo)** — objetos de storage enviados.
3. **Stores JSON locais** — estado de configuração e feature flags montado em `/app/feature-state/` no container da API (7 arquivos):
   - `features-state.json`
   - `module-settings.json`
   - `settings-state.json`
   - `mascot-racer.json`
   - `quizzes.json`
   - `quiz-sessions.json`
   - `word-clouds.json`

Os stores JSON usam `AtomicJsonStore` (`writeJsonFileAtomic`: arquivo temporário no mesmo diretório, `fsyncSync`, `renameSync` atômico e permissões restritivas) e caem para memória no desenvolvimento local quando a persistência não está configurada.

## Recovery Bundle v2.0.0

O backup coordenado é produzido por `scripts/backup.ts` (`make backup`) e contém:

```text
backups/<backupId>/
├── database/meetstack.dump        # pg_dump em formato custom
├── objects/                       # objetos S3/RustFS + index.json com SHA-256
├── local-state/                   # stores JSON de /app/feature-state (quando o container da API existe)
├── configuration/effective-config.json
├── metadata/db-summary.json       # tabelas e migrações Drizzle aplicadas
├── manifest.json                  # formatVersion 2.0.0, versão, checksums, identidade de origem
└── checksums.sha256
```

O backup é sequencial: primeiro a transação `pg_dump`, depois a listagem/download no S3 e a cópia do estado local. Para consistência estrita banco/objetos, interrompa escritas ou execute em uma janela de manutenção.

### Backup

```bash
# Configure a stack alvo (variáveis exportadas ou prefixadas ao make)
COMPOSE_PROJECT=meetstack \
POSTGRES_CONTAINER=meetstack-postgres \
S3_ENDPOINT=http://localhost:9000 \
S3_BUCKET=meetstack \
S3_ACCESS_KEY_ID=<access-key> \
S3_SECRET_ACCESS_KEY=<secret-key> \
CONFIRM_MAIN_STACK=sim \
make backup
```

- O script recusa a stack principal (`meetstack-postgres`, projeto `meetstack` ou endpoints S3 nas portas `3000/3002`) a menos que `CONFIRM_MAIN_STACK=sim` esteja definido.
- Garanta que o host alcance o endpoint S3 configurado e tenha espaço livre (`MIN_FREE_KB`, padrão 1 GiB).
- Variáveis opcionais: `BACKUP_DIR` (padrão `backups/`), `BACKUP_ID`, `API_CONTAINER`, `POSTGRES_USER`, `POSTGRES_DB`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`.
- O backup não exige container da API em execução para as camadas de banco/objetos; quando o container da API existe, `/app/feature-state` é incluído em `local-state/`. Caso contrário, `manifest.json` registra `local-state` em `absentComponents`.

### Verificação

```bash
BACKUP_BUNDLE=backups/<backupId> make backup-verify
```

A verificação confere o formato `2.x` de `manifest.json`, valida todos os arquivos listados em `checksums.sha256`, valida o dump com `pg_restore --list` e compara checksums dos objetos ativos, a menos que `VERIFY_LIVE_OBJECTS=0` seja definido.

### Restauração

A restauração é destrutiva e exige confirmações explícitas:

```bash
BACKUP_BUNDLE=backups/<backupId> \
CONFIRM_LIVE_RESTORE=sim \
ALLOW_TARGET_OVERWRITE=1 \
COMPOSE_PROJECT=meetstack \
POSTGRES_CONTAINER=meetstack-postgres \
S3_ENDPOINT=http://localhost:9000 \
S3_BUCKET=meetstack \
S3_ACCESS_KEY_ID=<access-key> \
S3_SECRET_ACCESS_KEY=<secret-key> \
make restore
```

O `scripts/restore.ts` verifica o bundle primeiro, restaura o dump PostgreSQL (`pg_restore --clean --if-exists --no-owner --no-privileges`), reenvia os objetos S3 e copia `local-state/` de volta ao volume de estado da API (`API_STATE_VOLUME`, padrão `<project>-api-data`) com ownership/permissões `1001:1001` e `0700`/`0600` por padrão (`API_STATE_UID`, `API_STATE_GID` sobrescrevem). Valide o ambiente restaurado com `make docker-smoke` e verificações da aplicação.

### Migração de estado local legado

`scripts/migrate-local-state.ts` migra os 7 arquivos de store de um container/diretório legado para o volume/diretório consolidado, comparando hashes SHA-256 e detectando conflitos. Suporta modo Docker (`SOURCE_CONTAINER` + `TARGET_STATE_VOLUME`) ou modo diretório (`LEGACY_STATE_DIR` + `TARGET_STATE_DIR`), com `DRY_RUN=1` e `MIGRATION_REPORT_PATH` opcionais. Recusa a stack principal a menos que `CONFIRM_MAIN_STACK=sim`.

### Script legado de restore-test

`make restore-verify` executa `scripts/restore-test.ts`, que espera o layout antigo de backups em `backups/manifests/*.json` e restaura o manifesto mais recente em um banco PostgreSQL isolado (`RESTORE_TEST_DB`, padrão `meetstack_restore_test`). Ele não é o verificador do Recovery Bundle v2.0.0; use `make backup-verify` para bundles v2.

## Limites operacionais

- Backup e restore exigem janela de manutenção ou quiescência de escritas para consistência entre stores.
- A arquitetura foi validada em instância única da API; réplicas horizontais não são suportadas.
- Não há transações distribuídas entre PostgreSQL, RustFS/S3 e stores JSON.
- Nunca faça commit de `.env`, `backups/` ou recovery bundles; mantenha cópias off-site conforme sua política de retenção.

```mermaid
flowchart LR
  PG[(PostgreSQL)] --> Dump[pg_dump -Fc]
  S3[(RustFS / S3)] --> Objects[objects/ + index.json]
  JSON[/app/feature-state] --> Local[local-state/]
  Dump --> Bundle[Recovery Bundle v2.0.0]
  Objects --> Bundle
  Local --> Bundle
  Bundle --> Manifest[manifest.json + checksums.sha256]
```
