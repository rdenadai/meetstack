# R4-A — Arquitetura de Persistência, Inventário e Contratos de Perda

## 1. Identidade do Candidato

- **Manifesto de referência R3:** `/tmp/meetstack-r3-evidence/candidate-manifest.json`
- **Identidade R4-A:** `/tmp/meetstack-r4-evidence/candidate-identity-initial.json`
- **HEAD:** `d5a9c505238ffadd5ac907e0ac35657b4b540f9e`
- **`pnpm-lock.yaml` SHA-256:** `8e2bcbd67d6e5d69c473699ad19df0bba364ad94b112bef6f2ff888bfca5d887`
- **Instalação principal:** 6 containers (`meetstack-web`, `meetstack-api`, `meetstack-postgres`, `meetstack-redis`, `meetstack-rustfs`, `meetstack-tunnel`) intactos.

## 2. Classificação de Autoridade de Estado (6 Categorias)

1. **PostgreSQL autoritativo (`DURABLE_AUTHORITATIVE_PG`):** Fonte da verdade transacional em PostgreSQL; perda compromete integridade.
2. **RustFS autoritativo (`DURABLE_AUTHORITATIVE_S3`):** Objetos binários em `S3_BUCKET` referenciados por `storage_files`; perda compromete integridade.
3. **Stores JSON duráveis (`DURABLE_LOCAL_JSON`):** Arquivos JSON em `/app/feature-state/*.json` no volume persistente `meetstack_api_data` (incluídos em `local-state/` do Recovery Bundle v2.0.0).
4. **Redis efêmero (`EPHEMERAL_REBUILDABLE`):** Estado em Redis/memória; perdido em restart, reconstruível a partir do PostgreSQL ou reconexão.
5. **Estado de conexão (`EPHEMERAL_NON_RECOVERABLE`):** Conexões WebSocket/Socket.IO ativas e salas em andamento.
6. **Preferências locais (`CLIENT_PREFERENCE`):** Preferências locais no navegador (`localStorage`/`sessionStorage`, ex: tema, idioma, cache offline de palco `meetstack_stage_cache_${code}`).

## 3. Matriz de Inventário Efetivo por Domínio (v0.2.0)

| Dado                                                                                                                                              | Módulo             | Categoria                   | Localização Efetiva (Runtime)             | Backup               | Restore                   | Perda aceitável                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | --------------------------- | ----------------------------------------- | -------------------- | ------------------------- | ---------------------------------- |
| `users`, `auth_sessions`, `password_reset_tokens`, `iam_audit_logs`, `system_bootstrap`, `roles`, `permissions`, `role_permissions`, `user_roles` | Core / IAM         | `DURABLE_AUTHORITATIVE_PG`  | PostgreSQL (9 tabelas)                    | Sim (`pg_dump -Fc`)  | Sim (`pg_restore`)        | Nenhuma (pós-backup: RPO)          |
| `sessions`, `storage_files`, `audit_logs`                                                                                                         | Core / Storage     | `DURABLE_AUTHORITATIVE_PG`  | PostgreSQL (3 tabelas)                    | Sim (`pg_dump -Fc`)  | Sim (`pg_restore`)        | Nenhuma (pós-backup: RPO)          |
| Objetos binários (PDF, PPTX, Slidev ZIP, imagens)                                                                                                 | Core / Storage     | `DURABLE_AUTHORITATIVE_S3`  | RustFS (`S3_BUCKET`)                      | Sim (`objects/`)     | Sim (`PutObject`)         | Nenhuma                            |
| `presentations`, `presentation_decks`                                                                                                             | Live Presentations | `DURABLE_AUTHORITATIVE_PG`  | PostgreSQL (2 tabelas) + RustFS           | Sim                  | Sim                       | Nenhuma                            |
| `raffle_sessions`, `participants`, `draw_history`                                                                                                 | Live Raffle        | `DURABLE_AUTHORITATIVE_PG`  | PostgreSQL (3 tabelas)                    | Sim                  | Sim                       | Nenhuma                            |
| `features-state.json` (`MEETSTACK_FEATURES_STORE`)                                                                                                | Core / Features    | `DURABLE_LOCAL_JSON`        | `/app/feature-state/features-state.json`  | Sim (`local-state/`) | Sim (`1001:1001`, `0600`) | Nenhuma (pós-backup: RPO)          |
| `module-settings.json` (`MEETSTACK_MODULE_SETTINGS_STORE`)                                                                                        | Core / Modules     | `DURABLE_LOCAL_JSON`        | `/app/feature-state/module-settings.json` | Sim (`local-state/`) | Sim (`1001:1001`, `0600`) | Nenhuma (pós-backup: RPO)          |
| `mascot-racer.json` (`MEETSTACK_RACER_STORE`)                                                                                                     | Mascot Racer       | `DURABLE_LOCAL_JSON`        | `/app/feature-state/mascot-racer.json`    | Sim (`local-state/`) | Sim (`1001:1001`, `0600`) | Nenhuma (pós-backup: RPO)          |
| `quizzes.json` (`MEETSTACK_QUIZ_STORE`)                                                                                                           | Live Quiz          | `DURABLE_LOCAL_JSON`        | `/app/feature-state/quizzes.json`         | Sim (`local-state/`) | Sim (`1001:1001`, `0600`) | Nenhuma (pós-backup: RPO)          |
| `quiz-sessions.json` (`MEETSTACK_QUIZ_SESSIONS_STORE`)                                                                                            | Live Quiz          | `DURABLE_LOCAL_JSON`        | `/app/feature-state/quiz-sessions.json`   | Sim (`local-state/`) | Sim (`1001:1001`, `0600`) | Nenhuma (pós-backup: RPO)          |
| `word-clouds.json` (`MEETSTACK_WC_STORE`)                                                                                                         | Word Cloud         | `DURABLE_LOCAL_JSON`        | `/app/feature-state/word-clouds.json`     | Sim (`local-state/`) | Sim (`1001:1001`, `0600`) | Nenhuma (pós-backup: RPO)          |
| `settings-state.json` (`MEETSTACK_SETTINGS_STORE`)                                                                                                | Core / Settings    | `DURABLE_LOCAL_JSON`        | `/app/feature-state/settings-state.json`  | Sim (`local-state/`) | Sim (`1001:1001`, `0600`) | Nenhuma (pós-backup: RPO)          |
| `CrmService` e `LiveInteractionService`                                                                                                           | CRM / Interactions | `EPHEMERAL_REBUILDABLE`     | Memória do processo API (shells Fase 0)   | Não                  | Não                       | Shells sem persistência em v0.2.0  |
| Pub/Sub Socket.IO, rate limit, presença transitória, locks curtos                                                                                 | Realtime / Infra   | `EPHEMERAL_REBUILDABLE`     | Redis 7                                   | Não                  | Não                       | Sim (reconexão / fallback)         |
| Conexões WebSocket/Socket.IO ativas                                                                                                               | Realtime           | `EPHEMERAL_NON_RECOVERABLE` | Memória Socket.IO                         | Não                  | Não                       | Sim (reentrada/refresh do cliente) |
| `meetstack_stage_cache_${code}`, tema, idioma                                                                                                     | Web / Cliente      | `CLIENT_PREFERENCE`         | `localStorage` / `sessionStorage`         | Não                  | Não                       | Recarregável do servidor           |

> **Nota sobre o schema Drizzle (`packages/core/src/db/schema.ts`):** O schema declara 39 tabelas DDL, porém **17 tabelas** são efetivamente usadas em runtime na `v0.2.0` (`apps/api/src/index.ts`). As outras 22 tabelas (`quizzes*`, `word_cloud*`, `feature_*`, `module_settings*`) existem no DDL para paridade futura e não estão ligadas aos serviços em execução nesta release.

## 4. Garantias e Limitações dos Stores JSON (`/app/feature-state`)

- **Semântica de escrita (7 stores `DURABLE_LOCAL_JSON`):**
  - Todos os 7 serviços (`FeatureAccessService`, `ModuleSettingsService`, `SettingsService`, `MascotRacerService`, `QuizManagementService`, `QuizSessionService`, `WordCloudService`) utilizam o helper compartilhado server-only `writeJsonFileAtomic` (`packages/core/src/persistence/atomic-json-store.ts`): arquivo temporário exclusivo (`wx`) no mesmo diretório (mesmo filesystem), permissões restritivas (`0700`/`0600`), `fsyncSync` no arquivo e diretório, substituição atômica via `renameSync`, cleanup de `.tmp` em falhas e propagação de erro com rollback do estado em memória (retornando HTTP `500` em falhas de persistência).
- **Backup, restore e permissões:**
  - `scripts/backup.ts` copia `/app/feature-state/.` via `docker cp` para `local-state/` no bundle. **Exige janela de manutenção / quiescência de escritas** (parar o container `api` antes do backup) para garantir consistência entre PostgreSQL, RustFS e os stores JSON.
  - `scripts/restore.ts` restaura `local-state/` no volume `meetstack_api_data` com ownership `1001:1001` (`nodejs:nodejs`, usuário não-root do container `api`), diretório `0700` e arquivos `0600` (sem permissões `777`).
- **Migração de instalações legadas (`/tmp/meetstack-data` → `/app/feature-state`):**
  - Executada de forma segura, idempotente, não destrutiva e com validação JSON + SHA-256 por `scripts/migrate-local-state.ts` (recusa sobrescrita silenciosa em conflitos com exit code `2`).
- **Limitações conhecidas:**
  - Suporta apenas **instância única** da API (sem locking distribuído entre réplicas).
  - Não há transações ACID entre PostgreSQL e stores JSON.

## 5. Auditoria do Redis e Contratos de Perda Aceitável

- **Papel efetivo do Redis:** Pub/Sub Socket.IO, rate limiting defensivo, presença transitória e locks distribuídos de curta duração. **Nenhum dado autoritativo reside exclusivamente no Redis.**
- **Perda do Redis:** A API degrada graciosamente (fallback validado com HTTP `200` em `/api/raffle/:code/public`); presença e contadores de rate limit são reconstruídos após reconexão.
