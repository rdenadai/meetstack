# Findings e blockers

| ID         | Severidade | Prioridade | Finding                                                                                                            | Estado              |
| ---------- | ---------- | ---------: | ------------------------------------------------------------------------------------------------------------------ | ------------------- |
| FND-1F-001 | HIGH       |         P0 | Não existe artefato/tag/commit identificável como v0.2.0; worktree tem 167 entradas modificadas/não rastreadas.    | BLOCKER             |
| FND-1F-002 | HIGH       |         P0 | Gate E2E falha: 3 passed, 13 failed, 1 interrupted, 58 did not run.                                                | BLOCKER             |
| FND-1F-003 | HIGH       |         P0 | `pnpm lint` falha com 4 errors; `pnpm format:check` falha em 8 arquivos.                                           | BLOCKER             |
| FND-1F-004 | HIGH       |         P1 | Auditoria de dependências reporta 1 HIGH e 3 MODERATE, incluindo `react-router`.                                   | BLOCKER             |
| FND-1C-001 | HIGH       |         P1 | Há scripts/artefatos de backup e benchmark, mas não há evidência de backup, restore ou PITR executado com sucesso. | BLOCKER operacional |
| FND-1B-001 | MEDIUM     |         P1 | Identidade fragmentada no frontend e sessão HTTP com `workspaceId = default`.                                      | GAP                 |
| FND-1E-001 | MEDIUM     |         P1 | Não há benchmark, carga, offline/reconnect ou degradação executados para o artefato.                               | GAP                 |
| FND-1B-002 | MEDIUM     |         P1 | Classificação manual de rotas e contratos de autorização distribuídos exigem revisão contínua.                     | RISCO               |
| FND-1D-001 | MEDIUM     |         P2 | Existência de testes de módulos não comprova os fluxos atuais sem E2E verde.                                       | GAP                 |

## Blockers de release

1. Identidade e versionamento do artefato não são reproduzíveis.
2. Gates de lint, formatação e E2E não estão verdes.
3. Existe vulnerabilidade HIGH reportada pelo audit de produção.
4. Recovery de dados não possui evidência operacional.

Nenhuma remediação foi executada nesta auditoria.
