# R4-B & R4-C — Integridade PostgreSQL, Migrations e Armazenamento RustFS

## 1. R4-B — Schema PostgreSQL e Migrations Drizzle (`meetstack-r4-src`)

Executado por `Nickel-R4-Data` (`a31@wal-desktop`) contra `meetstack-r4-src-postgres` (`127.0.0.1:55433`):

- **Inventário:** 2 schemas (`public`, `drizzle`), **39 tabelas** em `public` + `drizzle.__drizzle_migrations`, **101 constraints** (PK/FK/UNIQUE/CHECK) e **96 índices** (34 únicos).
- **Migrations oficiais (`pnpm --filter @meetstack/core db:migrate`):**
  - Banco vazio: **exit 0** (`1.45s`), 11 entries (`0000`..`0010`, IDs `1..11`).
  - Banco já migrado / execução repetida: **exit 0** (`1.02s` e `0.99s`), idempotente.
  - Banco populado: **exit 0** com preservação integral dos dados sintéticos.
  - Falha controlada (`r4_failure_test`): limpeza apenas de schema falhou (`exit 1`, `1.11s`) por resíduo de tipo `enum` (`participant_status`); recriação limpa do banco recuperou (`exit 0`, `1.55s`, 11 rows).
- **Atomicidade transacional:** `BEGIN ... INSERT ... ROLLBACK` e aborto controlado por divisão por zero deixaram `0` linhas parciais.

## 2. R4-C — Integração Real RustFS (Encerramento de `R3-RES-001`)

Executado `apps/api/test/storage-integration.test.ts` contra `meetstack-r4-src` (`MEETSTACK_TEST_S3_ENDPOINT=http://127.0.0.1:59010`, `MEETSTACK_TEST_DATABASE_URL=...55433/meetstack`):

- **Resultado oficial:** **1 passed, 0 skipped, exit 0 (`2.20s`)** — repetido após `docker restart` e `rm/recreate` do container RustFS preservando o volume (`1/1 PASS`, `0 skipped`, `2.20s`).
- **Ressalva `R3-RES-001`:** **RESOLVIDA.**
- **Sonda direta S3 (`@aws-sdk/client-s3`):** Upload de objeto sintético (`33 bytes`, SHA-256 `a32de74cce3e815d2a20c175e693e17bc6ee6de8bf6378203b9959125fa7c4c0`), `HeadObject`, `GetObject` com SHA-256 idêntico após restart e recreate do RustFS, listagem e `DeleteObject` validados.
- **Consistência PostgreSQL ↔ RustFS:** `/api/storage/reconcile` retornou `checked: 1, missing: []` em modo não destrutivo.
