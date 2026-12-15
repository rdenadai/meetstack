# R4-D, R4-E & R4-G — Backup Coordenado, Consistência, Restore, Drills & Runbooks

## 1. Recovery Bundle v2.0.0 & Estratégia de Consistência (`R4-DATA-001`, `R4-DATA-005`)

- **Estrutura do bundle:** `manifest.json` (`formatVersion: "2.0.0"`), `database/meetstack.dump` (`pg_dump -Fc`), `objects/` + `objects/index.json`, `local-state/` (`/app/feature-state/*.json` do volume `meetstack_api_data`), `configuration/effective-config.json` (sanitizado, zero secrets), `metadata/db-summary.json`, `checksums.sha256`.
- **Estratégia de consistência:** `pg_dump -Fc` (snapshot transacional do PostgreSQL) e `ListObjectsV2`/`GetObject` (RustFS) + `docker cp` (`/app/feature-state`) são executados sequencialmente. Portanto, **o backup consistente exige janela de manutenção / quiescência de escritas** (parar o container `api` antes do backup).
- **Atomicidade de validação:** `manifest.json` é gravado por último. Backups parciais ou corrompidos são rejeitados por `backup-verify.ts` (6/6 testes negativos aprovados).
- **Segredos e destino:** Segredos (`.env`, tokens, senhas) não integram o bundle e possuem gestão separada. Destinos novos exigem criação prévia do bucket (`R4-DATA-003`).
- **Travas operacionais:** Recusa operar na stack principal (`meetstack` / `meetstack-postgres`) sem `CONFIRM_MAIN_STACK=sim` / `CONFIRM_LIVE_RESTORE=sim`; exige `ALLOW_TARGET_OVERWRITE=1` para sobrescrever destino.

## 2. Recuperação dos 6 Módulos (`meetstack-r4-src` → `meetstack-r4-dst`, `bundle-6mod`)

Evidências: `/tmp/meetstack-r4-evidence/module-recovery-before.json` e `module-recovery-after.json` (**6/6 PASS**):

- **Core / IAM:** `r4admin@meetstack.local` + `r4org@meetstack.local` login `200`, workspace settings `200`.
- **Live Presentations:** sessão pública `200` (`deckFound: true`), PDF `200` com SHA-256 idêntico (`f3a52484e606d3cca6e362f17d2b305118e33056b673452659780afc9c75050e`).
- **Live Raffle:** `200` (`"R4 Recovery Raffle"`, código `9H8ARC`).
- **Live Quiz:** `200` (`found: true` via `local-state/quizzes.json`).
- **Word Cloud:** `200` (`found: true` via `local-state/word-clouds.json`).
- **Mascot Racer:** `200` (`found: true` via `local-state/mascot-racer.json`).

## 3. Matriz de Incidentes R4-E (`meetstack-r4-src`)

- **Perda do Redis:** API manteve `/api/raffle/WCR62D/public` em **HTTP 200**; após `docker start`, `/health` retornou **HTTP 200**.
- **Indisponibilidade RustFS:** Download retornou **HTTP 503** limpo sem crash da API; após `docker start`, `/health` retornou **HTTP 200**.

## 4. Recovery Drills (R4-G) e RPO/RTO Observados

| Drill   | Cenário                                  | Restore Dados              | Startup Serviços | Disponibilidade / Validação       | RTO Total | RPO Observado           | Resultado |
| ------- | ---------------------------------------- | -------------------------- | ---------------- | --------------------------------- | --------- | ----------------------- | --------- |
| Drill 1 | Service Restart (`r4-src`)               | `0s` (volumes preservados) | `7s`             | `/health` `200` em `19:49:59`     | **7s**    | `0` (sem perda)         | **PASS**  |
| Drill 2 | Database Recovery (`r4-dst`)             | `1s` (`pg_restore`)        | —                | `19:50:14`                        | **1s**    | Ponto do bundle         | **PASS**  |
| Drill 3 | Object Storage Recovery (`r4-dst`)       | `2s` (`PutObject`)         | —                | `19:50:16`                        | **2s**    | Ponto do bundle         | **PASS**  |
| Drill 4 | Complete Application Recovery (`r4-dst`) | `3s`                       | `12s`            | `19:49:32` (IAM+PDF+Raffle `200`) | **15s**   | Ponto do bundle         | **PASS**  |
| Drill 5 | Failed Upgrade Recovery (`r4-upgrade`)   | `<1s`                      | —                | `19:44:43` (`5` migrations)       | **<1s**   | Ponto pré-upgrade (`0`) | **PASS**  |

_Limitação RPO:_ O RPO temporal entre o último backup e um incidente depende da frequência de agendamento de backups em produção (não há SLA inventado).

## 5. Runbooks Operacionais Consolidados

- **Backup:** `COMPOSE_PROJECT=<proj> BACKUP_DIR=<dir> S3_ENDPOINT=<url> S3_BUCKET=<bucket> S3_ACCESS_KEY_ID=<key> S3_SECRET_ACCESS_KEY=<sec> make backup` (parar `api` antes para quiescência).
- **Backup Verify:** `COMPOSE_PROJECT=<proj> BACKUP_BUNDLE=<dir>/<id> S3_ENDPOINT=<url> S3_BUCKET=<bucket> make backup-verify`
- **Restore:** Criar bucket de destino (`R4-DATA-003`) e executar `COMPOSE_PROJECT=<proj> ALLOW_TARGET_OVERWRITE=1 BACKUP_BUNDLE=<dir>/<id> S3_ENDPOINT=<url> S3_BUCKET=<bucket> make restore` (restaura `local-state/` com ownership `1001:1001` `nodejs:nodejs`, diretórios `0700` e arquivos `0600` — sem `chmod 777`).
- **Migração de stores legados (`/tmp/meetstack-data` → `/app/feature-state`):** Executar manualmente `SOURCE_CONTAINER=<container> TARGET_STATE_VOLUME=<volume> pnpm exec tsx scripts/migrate-local-state.ts` (ou modo diretório com `LEGACY_STATE_DIR` + `TARGET_STATE_DIR`; sem alvo no `Makefile`). Idempotente, não destrutivo, valida JSON + SHA-256 e recusa sobrescrita em conflito com exit `2`.
- **Restore Verify:** `make restore-verify`

## 6. R4 Data Integrity Closure Drills (`R4-DATA-006` & `R4-DATA-008`)

- **Drill `R4-DATA-006` (`settings-state.json` em `meetstack-r1` + volume de restore descartável):**
  - `MEETSTACK_SETTINGS_STORE=/app/feature-state/settings-state.json` confirmado no container `meetstack-r1-api`.
  - `PATCH /api/settings/workspace` (`200`) gravou `/app/feature-state/settings-state.json` com `1001:1001` e modo `0600`.
  - `scripts/backup.ts` gerou `backup_1797296001689` contendo `local-state/settings-state.json` (`SHA-256: 5d2849ec3d50d13374abebe686d51345ac1a9d2726b9939ec72d833620bdefd0` em `checksums.sha256`).
  - Persistência confirmada após `docker restart meetstack-r1-api` e `docker compose ... up -d --force-recreate --no-deps api`.
  - Restore em volume isolado (`meetstack-r4-closure-restore-vol`) validado com `1001:1001`, diretório `0700` e `settings-state.json` `0600`.
- **Drill `R4-DATA-008` (Migração fail-safe em modo Docker):**
  - 7 stores legados (incluindo `settings-state.json`): Run 1 exit `0` (7/7 `migrated`, `1001:1001`, `0700`/`0600`), Run 2 exit `0` (7/7 `already_migrated`), conflito exit `2` (sem sobrescrita), container inexistente exit `1`.
