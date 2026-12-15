# Data Migration & Persistence Audit Plan — MeetStack v0.2.x

**Commit Base:** `d5a9c50`  
**Princípios:** PostgreSQL como fonte de verdade durável; Redis opcional para dados efêmeros/rate limit; RustFS/S3 para assets; preservação integral de dados existentes na migração `v0.1.2 → v0.2.x` (sem `reset`/`drop` destrutivo).

---

## 1. Auditoria de Persistência Atual (`v0.1.2`)

| Domínio / Entidade                            | Armazenamento Atual                                                                                  | Durável em Restart/Recriação Docker?    | Transações / Concorrência           | Lacunas Identificadas                                                                                                   |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------- | --------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Sessions (Core)**                           | PostgreSQL (`sessions`) + fallback `InMemorySessionStore`                                            | ✅ Sim (`postgres_data`)                | Constraints (`code`, `version`)     | Ok                                                                                                                      |
| **Live Draw (Raffle)**                        | PostgreSQL (`raffle_sessions`, `participants`, `draw_history`, `audit_logs`)                         | ✅ Sim (`postgres_data`)                | ✅ `SELECT ... FOR UPDATE` + CSPRNG | Referência de maturidade                                                                                                |
| **Live Presentations**                        | PostgreSQL (`presentation_decks`, `presentations`) + RustFS/S3 (`storage_files`)                     | ✅ Sim (`postgres_data`, `rustfs_data`) | Constraints de slides/hash          | Falta separação de auth de palco vs plateia                                                                             |
| **Live Quiz (Definições & Sessões)**          | `/tmp/meetstack-data/quizzes.json` e `quiz-sessions.json` (`server.ts:238,242`)                      | ❌ **NÃO** (sem volume Docker)          | ❌ `fs.writeFileSync` síncrono      | Tabelas Drizzle (`quizzes`, `quiz_rounds`, `quiz_questions`, etc.) já existem em `schema.ts`, mas não estão conectadas! |
| **Word Cloud (Atividades & Sessões)**         | Atividades em `/tmp/meetstack-data/word-clouds.json` (`server.ts:257`); **sessões em RAM**           | ❌ **NÃO**                              | ❌ `fs.writeFileSync` + RAM         | Perda imediata de nuvens ativas em restart                                                                              |
| **Mascot Racer**                              | `/tmp/meetstack-data/mascot-racer.json` (`server.ts:226`)                                            | ❌ **NÃO**                              | ❌ `fs.writeFileSync`               | Sem tabela PostgreSQL                                                                                                   |
| **Feature Flags, Module Settings & Settings** | `/tmp/meetstack-data/{features-state,module-settings,settings-state}.json` (`server.ts:112,123,134`) | ❌ **NÃO**                              | ❌ `fs.writeFileSync`               | Tabelas `feature_configurations` / `feature_access_targets` já existem no Drizzle, mas API grava em `/tmp`              |
| **CRM (Beta / Disabled)**                     | 100% em memória (`new CrmService()`, `server.ts:264`)                                                | ❌ **NÃO**                              | ❌ RAM                              | Congelado (Layer 2); se mantido oculto, não exige migração prioritária                                                  |
| **IAM (Users, Roles, Sessions, Audit)**       | **Inexistente**                                                                                      | —                                       | —                                   | A implementar no PostgreSQL em `1B.2` / `1B.3`                                                                          |

---

## 2. Estratégia Segura de Migração (`v0.1.2 → v0.2.x`)

1. **Migrations Aditivas Versionadas (Drizzle Kit):**
   - `00xx_iam_identity.sql` (`1B.2`): cria `users`, `auth_sessions`, `password_reset_tokens`, `iam_audit_logs`, `system_bootstrap`. Nenhuma tabela existente é removida ou truncada.
   - `00xx_iam_rbac.sql` (`1B.3`): cria `roles`, `permissions`, `role_permissions`, `user_roles` e executa seed idempotente (`ON CONFLICT DO NOTHING`) das 5 roles de sistema (`ADMIN`, `ORGANIZER`, `HOST`, `MODERATOR`, `VIEWER`) e do catálogo de permissões.
   - `00xx_persistence_unification.sql` (`1C`): cria/completa tabelas faltantes (`word_clouds`, `word_cloud_sessions`, `mascot_races`, `workspace_settings`) mantendo compatibilidade retroativa.
2. **Importador Idempotente de Legado (`/tmp/meetstack-data/*.json` → PostgreSQL):**
   - Na subida da `v0.2.x` (ou via comando `pnpm db:migrate-legacy-json`), se existirem arquivos em `MEETSTACK_DATA_DIR` / `/tmp/meetstack-data/*.json`, o migrador importa registros ausentes usando `INSERT ... ON CONFLICT DO NOTHING` dentro de transação, gera relatório sanitizado e **nunca** apaga os JSONs originais sem confirmação (renomeia/marca `.migrated` somente após commit verificado).
3. **Preservação de Sessões & Decks Existentes:**
   - `sessions`, `presentation_decks`, `presentations`, `raffle_sessions`, `participants`, `draw_history` e `storage_files` permanecem intactos; colunas novas de ownership (`created_by_user_id`) são adicionadas como `NULLABLE` para não quebrar registros legados da `v0.1.x`.
4. **Backup & Restore Obrigatórios antes do Upgrade (`1C`):**
   - Documentar e testar em CI/staging o fluxo `pg_dump --format=custom` + backup de bucket RustFS/S3 + `pg_restore` em container recriado do zero, validando integridade referencial e contagem de registros.
