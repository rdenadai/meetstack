# MeetStack v0.2.0 — R4: Persistence, Backup & Disaster Recovery

- **Release:** MeetStack v0.2.0 — Foundation & Hardening
- **HEAD de referência:** `d5a9c505238ffadd5ac907e0ac35657b4b540f9e` (candidato congelado em `/tmp/meetstack-r4-evidence/final-candidate-manifest.json`)
- **Status:** **GO WITH RESERVATIONS** (R4 Final Recovery Acceptance + R4 Targeted Hardening `R4-DATA-005` concluídos; aguardando autorização explícita para R5)
- **Instalação principal (`meetstack-*`, portas `3000`/`3002`):** **100% intacta e preservada**

## Índice de Documentos

- [persistence-architecture.md](./persistence-architecture.md) — Inventário de persistência (7 domínios, 39 tabelas + stores JSON locais `/app/feature-state`), classificação de autoridade de estado, auditoria Redis e contratos de perda aceitável (R4-A).
- [database-and-storage-validation.md](./database-and-storage-validation.md) — Integridade PostgreSQL, migrations Drizzle (`0000`..`0010`), integração real RustFS (`storage-integration.test.ts` — encerra `R3-RES-001`) e consistência banco↔objeto (R4-B, R4-C).
- [backup-restore-and-drills.md](./backup-restore-and-drills.md) — Recovery Bundle v2.0.0 (`database/`, `objects/`, `local-state/`, `configuration/`, `metadata/`), recuperação dos 6 módulos (`bundle-6mod`), consistência e quiescência de escritas, testes negativos, Drills 1–5, RPO/RTO e runbooks operacionais (R4-D, R4-E, R4-G).
- [upgrade-and-rollback.md](./upgrade-and-rollback.md) — Upgrade `v0.1.2` (`4df54549`) → `v0.2.0`, compatibilidade IAM/dados legados e rollback funcional completo com inicialização da API `v0.1.2` (R4-F).
- [persistence-findings.md](./persistence-findings.md) — Registro de findings `R4-DATA-001`..`R4-DATA-005`, reconciliação das 5 falhas da Campanha A anterior, idempotência persistente sem `--clean`, encerramento de `R3-RES-001` e ressalvas herdadas.
- [final-decision.md](./final-decision.md) — Quality gates (11/11), Campanhas finais A e B (`81/81 PASS` cada), auditoria independente (`Bit-R4-Final-Audit`, OpenCode FREE_ONLY), Matriz de Aceitação Final (12 gates obrigatórios) e decisão fundamentada (R4-H).
