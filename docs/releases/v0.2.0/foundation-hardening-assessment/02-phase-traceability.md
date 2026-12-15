# Matriz de rastreabilidade 1A–1F

| Fase | Requisito auditado                  | Implementação   | Validação                     | Readiness               | Evidência                                                                                   |
| ---- | ----------------------------------- | --------------- | ----------------------------- | ----------------------- | ------------------------------------------------------------------------------------------- |
| 1A   | Benchmark/rebaseline                | PARTIAL         | NOT TESTED                    | NEEDS VALIDATION        | `scripts/benchmark/benchmark_runner.py` e campanhas existem; nenhuma campanha foi executada |
| 1A   | Baseline de qualidade               | PARTIAL         | FAIL                          | NEEDS ADJUSTMENT        | `pnpm lint`, `pnpm format:check`                                                            |
| 1A   | Artefato comparável                 | NOT IMPLEMENTED | NOT TESTED                    | NOT READY               | versão 0.1.2 e worktree sujo                                                                |
| 1B   | Sessão, cookies e CSRF              | IMPLEMENTED     | PASS/PARTIAL                  | READY WITH RESERVATIONS | `apps/api/src/auth-middleware.ts`; testes IAM                                               |
| 1B   | RBAC/deny-by-default                | IMPLEMENTED     | PASS/PARTIAL                  | READY WITH RESERVATIONS | `apps/api/src/authorization-middleware.ts`                                                  |
| 1B   | Fonte única de identidade/workspace | PARTIAL         | NOT TESTED                    | NEEDS ADJUSTMENT        | múltiplos endpoints/contextos; workspace `default`                                          |
| 1C   | PostgreSQL/Drizzle/migrations       | IMPLEMENTED     | PASS/PARTIAL                  | READY WITH RESERVATIONS | `packages/core/src/db`                                                                      |
| 1C   | Fallback offline de desenvolvimento | IMPLEMENTED     | PASS                          | N/A produção            | `apps/api/src/index.ts`                                                                     |
| 1C   | Backup/restore/PITR                 | PARTIAL         | NOT TESTED                    | NOT READY               | scripts/backup existem; nenhum ciclo real foi executado                                     |
| 1D   | Manifests/registro/rotas            | IMPLEMENTED     | PARTIAL                       | READY WITH RESERVATIONS | módulos e contratos existentes                                                              |
| 1D   | Testes de módulos                   | IMPLEMENTED     | PASS parcial                  | READY WITH RESERVATIONS | `pnpm test`                                                                                 |
| 1D   | Fluxos E2E de módulos               | PARTIAL         | FAIL                          | NEEDS VALIDATION        | `pnpm test:e2e`                                                                             |
| 1E   | Cache/offline/reconnect no Stage    | PARTIAL         | NOT TESTED                    | NEEDS VALIDATION        | `StageView.tsx`                                                                             |
| 1E   | Performance/carga/benchmarks        | UNKNOWN         | NOT TESTED                    | NEEDS VALIDATION        | nenhum resultado localizado                                                                 |
| 1E   | Acessibilidade real/mobile          | PARTIAL         | NOT TESTED                    | NEEDS VALIDATION        | sem axe/teclado/viewport executados                                                         |
| 1F   | CI e security workflows             | IMPLEMENTED     | NOT TESTED para este artefato | NEEDS VALIDATION        | `.github/workflows/`                                                                        |
| 1F   | Release version/tag                 | NOT IMPLEMENTED | FAIL                          | NOT READY               | sem v0.2.0                                                                                  |
| 1F   | Gates finais                        | PARTIAL         | FAIL                          | NO-GO                   | lint, format, E2E, audit                                                                    |

## Evidência do E2E

O Playwright executou 75 casos contabilizados: 3 passaram, 13 falharam, 1 foi interrompido e 58 não executaram. Falhas observadas incluem `html[lang]` permanecendo `pt-BR` após seleção de English e ausência do botão “Tools” esperado pelos testes.

## Evidência de dependências

`pnpm audit --prod --audit-level=high` reportou 4 vulnerabilidades: 1 HIGH e 3 MODERATE. A HIGH afeta `react-router` transitivamente via `apps__web > react-router-dom > react-router`, em versão vulnerável ao advisory `GHSA-x8j4-g9rr-8j87`.
