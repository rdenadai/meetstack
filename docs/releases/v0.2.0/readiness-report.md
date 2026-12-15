# MeetStack v0.2.0 — Relatório de Prontidão para Release

| Campo                        | Valor                                                               |
| ---------------------------- | ------------------------------------------------------------------- |
| Data da auditoria            | 2026-12-13T15:43:44-03:00                                           |
| HEAD auditado                | `d5a9c505238ffadd5ac907e0ac35657b4b540f9e` (`main`)                 |
| Última release anterior      | `v0.1.2` (tags: v0.1.0, v0.1.1, v0.1.2; **não existe** tag v0.2.0)  |
| Estado da árvore de trabalho | Sujo, não versionado — tratado como trabalho local de v0.2.0        |
| Diff vs HEAD                 | `104 M`, `59 ??`, `1 A`, `1 D` (162 linhas de status)               |
| Escopo                       | Auditoria somente-leitura. Nenhum fix, commit, push, tag ou release |
| Evidência                    | `docs/releases/v0.2.0/evidence/` (snapshots + 15 logs)              |

---

## 1. Sumário executivo

A auditoria confirma que o MeetStack tem uma base funcional real: o monorepo compila os pacotes de domínio, os testes unitários e de integração passam sem cache, as migrations aplicam de forma limpa e idempotente em banco isolado, persistência sobrevive a restart, e backup/restore (`pg_dump`/`pg_restore`) funciona. A camada de autenticação e a matriz de autorização negam por padrão e rejeitam cookies forjados. Os cinco módulos têm rotas registradas e manifestos válidos.

Ao mesmo tempo, o estado atual **não paga os portões de qualidade**: `typecheck` (exit 2), `lint` (exit 1), `format:check` (exit 1) e `build` (exit 2) falham. A suíte E2E falha em massa (`exit 1`, 14 passaram, 61 falharam, 101 pulados). Há uma vulnerabilidade de severidade alta em `react-router` (ReDoS) sem patch aplicado. A versão do projeto continua `0.1.2`, sem entrada de changelog para v0.2.0. Não existe wizard de setup/onboarding. O rate limiting global não cobre as rotas de plugins filhos.

Esses problemas são, em sua maioria, bloqueadores mecânicos e não falhas de arquitetura. A maior parte dos erros de `typecheck`/`build` vem de um único arquivo em edição concorrente (`apps/web/src/components/Sidebar.tsx`). Corrigidos os portões e a dependência vulnerável, a release fica tecnicamente viável.

**Veredito: NO-GO** (com caminho curto para GO WITH RESERVATIONS após correções mecânicas — ver §10).

---

## 2. Metodologia e limitações

- **Fonte de requisitos:** `ROADMAP.md` (17 linhas; define escopo liberado em v0.1.0 e backlog Layer 2+) e o diff da árvore de trabalho. **Não existe especificação explícita de v0.2.0**; o escopo foi inferido do diff, do `CHANGELOG.md` e dos documentos de planejamento.
- **Evidência independente:** todos os portões foram reexecutados localmente com códigos de saída reais capturados em disco. Relatórios anteriores no repositório (`FINDINGS_REGISTER.md`, `SECURITY_ASSESSMENT.md`, `RBAC_AUDIT_REPORT.md`, `RELATORIO_FINAL.md`, relatórios de fase, `agent-outputs/*`) foram tratados **apenas como alegações** e nunca copiados como fato.
- **Resultados cacheados:** a primeira execução de `pnpm test` foi integralmente cacheada (`Cached: 19 cached, 20 total`) e **descartada como prova**. A execução sem cache (`Cached: 0 cached, 20 total`) é a evidência que vale.
- **Contagens:** nenhuma métrica é expressa em percentual. Cada estado é contado por número absoluto. Testes pulados/cancelados/bloqueados **nunca** contam como aprovados.
- **Ambiente:** a pilha Docker em execução (`meetstack-web`, `meetstack-api`, `meetstack-postgres`, `meetstack-redis`, `meetstack-rustfs`, `meetstack-tunnel`) **não foi parada nem alterada**. Testes que mudam estado rodaram em containers/redes/volumes isolados (`meetstack-audit-pg`, `meetstack-audit-net`), removidos ao final.
- **Limitação imposta pelo escopo:** a validação E2E contra a árvore atual ficou bloqueada pela edição concorrente de `Sidebar.tsx`, cuja falha de compilação impede gerar um `dist/` limpo. Os E2E registrados rodaram contra um `dist/` de host desatualizado (ver Achado F-05).

---

## 3. Legenda de classificação

**Estado de implementação:** `Implementado` · `Parcial` · `Não implementado` · `Não aplicável`

**Estado de validação:** `Validado em execução` · `Evidência apenas estática` · `Falhou na validação` · `Bloqueado por ambiente` · `Não executado`

---

## 4. Matriz de requisitos

| ID   | Área      | Requisito                                                       | Implementação    | Validação                 | Evidência                                                                                                                      | Lacuna                                                                       | Prioridade                                           |
| ---- | --------- | --------------------------------------------------------------- | ---------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- | ---------------------------------------------------- |
| R-01 | Baseline  | Versão do projeto coerente para v0.2.0                          | Parcial          | Evidência apenas estática | `package.json` (raiz/api/web) `0.1.2`; `packages/core` `0.1.0`; `CHANGELOG.md` topo `[0.1.2]`                                  | Sem bump para 0.2.0 e sem entrada de changelog v0.2.0                        | Bloqueador                                           |
| R-02 | IAM       | Autenticação por sessão (cookie) com rejeição de cookie forjado | Implementado     | Validado em execução      | `security-probes.log`: `/api/me` 401 sem sessão; cookie forjado rejeitado                                                      | —                                                                            | —                                                    |
| R-03 | IAM       | Política de autorização deny-by-default por rota                | Implementado     | Validado em execução      | `apps/api/src/authorization-middleware.ts` `classifyHttpRoute`; matriz 401 em 12 rotas protegidas                              | Rótulos "None" na matriz de rotas são nível-handler, não bypass              | —                                                    |
| R-04 | IAM       | Endpoints públicos deliberados e mínimos                        | Implementado     | Validado em execução      | `security-probes.log`: 200 em `/api/me/capabilities`, `/api/tools`, `/api/settings/about`, `/api/settings/registry`, `/health` | —                                                                            | —                                                    |
| R-05 | IAM       | Isolamento de notas de orador (host-only)                       | Implementado     | Evidência apenas estática | `realtime.ts` (namespace `/presentations` com auth de handshake); notas só no host                                             | Falta teste de execução dedicado de vazamento                                | Média                                                |
| R-06 | Segurança | Rate limiting global efetivo                                    | Parcial          | Falhou na validação       | `security-ratelimit.log`: rajada 1300/1300 não limitada em rota de plugin                                                      | Rotas filhas de settings/features não herdam `rateLimit`                     | Alta                                                 |
| R-07 | Segurança | Proteção SSRF em saídas externas                                | Parcial          | Evidência apenas estática | `apps/api/src/security/ssrf-guard.ts` existe, **sem chamador de produção**                                                     | Guard presente mas não ligado às rotas                                       | Média                                                |
| R-08 | Segurança | Import de apresentação com limites de zip (zip-slip/bomba)      | Implementado     | Evidência apenas estática | `zip-guard.ts` + chamada `extractZipSafely` em `presentation-import-routes.ts` (~L679)                                         | Sem teste de execução adversarial de zip                                     | Média                                                |
| R-09 | Setup/UX  | Wizard de setup/onboarding                                      | Não implementado | Evidência apenas estática | `grep -ril "wizard"` em `apps/web/src` + `apps/api/src` = 0 arquivos; nenhuma rota de setup                                    | Recurso inexistente                                                          | Decisão de produto                                   |
| R-10 | Setup/UX  | Tela de settings (workspace/preferências/registry)              | Implementado     | Validado em execução      | `/api/settings/workspace` 401 e `/api/settings/preferences` 401 sem sessão; `/api/settings/registry` 200 público               | Sem validação E2E de UI (bloqueada)                                          | Média                                                |
| R-11 | Módulo    | Live Presentations — rotas e manifesto                          | Implementado     | Evidência apenas estática | 20 rotas mapeadas; manifesto `0.1.0`                                                                                           | Sem regressão funcional E2E (bloqueada)                                      | Alta                                                 |
| R-12 | Módulo    | Live Raffle — rotas e manifesto                                 | Implementado     | Evidência apenas estática | 9 rotas; auth de namespace Socket.IO; manifesto `0.1.0`                                                                        | Sorteio transacional validado só por testes de integração pulados em DB real | Alta                                                 |
| R-13 | Módulo    | Live Interactions (quiz + word-cloud)                           | Implementado     | Evidência apenas estática | ~25 rotas (quiz) + ~24 (word-cloud) + 9 base; manifesto `0.1.0`                                                                | Regressão E2E bloqueada                                                      | Alta                                                 |
| R-14 | Módulo    | Mascot Racer                                                    | Implementado     | Evidência apenas estática | 3 rotas; `/api/mascot-racer/sessions` 401 sem sessão                                                                           | Regressão E2E bloqueada                                                      | Média                                                |
| R-15 | Módulo    | CRM                                                             | Implementado     | Evidência apenas estática | 26 rotas; `/api/crm/leads` 401 sem sessão                                                                                      | Regressão E2E bloqueada                                                      | Média                                                |
| R-16 | Infra     | Docker Compose base + overlays dev/prod                         | Implementado     | Validado em execução      | `infra/docker-compose.yml                                                                                                      | .dev.yml                                                                     | .prod.yml`; `config` render exit 0 nos dois overlays | Diretório `infra/configs/*` morto (não montado) | Média |
| R-17 | Infra     | Persistência sobrevive a restart                                | Implementado     | Validado em execução      | `persistence-isolated.log`: 1 linha antes/depois de restart; `restart_exit=0`                                                  | —                                                                            | —                                                    |
| R-18 | Dados     | Migrations aplicam limpa e idempotentemente                     | Implementado     | Validado em execução      | `migration-isolated.log` `EXIT=0`; 11 migrations; 39 tabelas                                                                   | Sem integração de migrate automático no startup de container                 | Alta                                                 |
| R-19 | Dados     | Backup/restore (`pg_dump -Fc` / `pg_restore`)                   | Implementado     | Validado em execução      | `backup-restore-isolated.log`: `dump_exit=0`, `clean_restore_exit=0`, 39 tabelas + linha-prova                                 | Restore sobre DB populado retorna 1 (esperado)                               | —                                                    |
| R-20 | Qualidade | Portão `typecheck`                                              | Implementado     | Falhou na validação       | `gate-typecheck.log` exit 2; 10 erros em `Sidebar.tsx`                                                                         | Arquivo em edição concorrente                                                | Bloqueador                                           |
| R-21 | Qualidade | Portão `lint`                                                   | Implementado     | Falhou na validação       | `gate-lint.log` exit 1; 60 problemas (14 erros, 46 avisos)                                                                     | Erros em 4 arquivos + `Sidebar.tsx`                                          | Bloqueador                                           |
| R-22 | Qualidade | Portão `format:check`                                           | Implementado     | Falhou na validação       | `gate-format.log` exit 1; 4 arquivos                                                                                           | Inclui `RBAC_AUDIT_REPORT.md` (artefato de auditoria)                        | Bloqueador                                           |
| R-23 | Qualidade | Portão `build`                                                  | Implementado     | Falhou na validação       | `gate-build.log` exit 2; 10 de 11 tasks ok, `@meetstack/web#build` falha                                                       | Mesma causa do typecheck                                                     | Bloqueador                                           |
| R-24 | Qualidade | Portão `test` (sem cache)                                       | Implementado     | Validado em execução      | `gate-test-nocache.log` exit 0; 20/20 tasks; 388 aprovados, 29 pulados                                                         | 29 pulados não contam como aprovados                                         | —                                                    |
| R-25 | Qualidade | Portão `orchestration-test`                                     | Implementado     | Validado em execução      | `gate-orchestration.log` exit 0; 38/38                                                                                         | —                                                                            | —                                                    |
| R-26 | Qualidade | Portão E2E (Playwright/Chromium)                                | Implementado     | Falhou na validação       | `gate-e2e.log` exit 1; 14 passaram, 61 falharam, 101 pulados                                                                   | Rodou contra `dist/` desatualizado; ver F-05                                 | Bloqueador                                           |
| R-27 | Segurança | Sem dependências vulneráveis de severidade alta                 | Parcial          | Falhou na validação       | `gate-audit.log`: 4 vulns (3 moderadas, 1 alta) — `react-router` ReDoS, patch `>=7.18.3`                                       | Dependência vulnerável não atualizada                                        | Bloqueador                                           |
| R-28 | Release   | Compatibilidade de variáveis de ambiente documentada            | Implementado     | Evidência apenas estática | `.env.example` com 31 chaves (modos, portas, DATABASE__, REDIS__, TUNNEL_*)                                                    | Sem diff explícito v0.1.2→v0.2.0                                             | Média                                                |
| R-29 | Release   | Ordem/segurança de migrations em DB v0.1.x populado             | Parcial          | Não executado             | Migrations `0000`…`0010`; sem caminho de upgrade testado                                                                       | Sem teste contra DB populado de release anterior                             | Alta                                                 |
| R-30 | Release   | Doc de rollback e breaking changes                              | Não implementado | Evidência apenas estática | Sem seção de rollback/breaking no `CHANGELOG.md` v0.2.0                                                                        | Documentação de release ausente                                              | Alta                                                 |

**Contagem por estado de implementação:** Implementado — 23 · Parcial — 5 · Não implementado — 2 · Não aplicável — 0 · (total 30)

**Contagem por estado de validação:** Validado em execução — 10 · Evidência apenas estática — 12 · Falhou na validação — 7 · Bloqueado por ambiente — 0 · Não executado — 1

---

## 5. Achados

Cada achado traz ID, severidade, esperado vs observado, evidência, reprodução, impacto, correção sugerida e critério de aceite. **Nenhuma correção foi aplicada** (§ escopo).

### F-01 — `typecheck` e `build` falham por arquivo em edição concorrente

- **Severidade:** Bloqueador
- **Esperado:** `pnpm typecheck` e `pnpm build` exit 0.
- **Observado:** ambos exit 2. Todos os erros em `apps/web/src/components/Sidebar.tsx`: 9× `TS6133` (imports não usados: `ChevronDown`, `Wrench`, `LayoutGrid`, `Handshake`, `Calendar`, `Workflow` e outros) e `TS2304: Cannot find name 'SidebarNavItems'` em 199:8.
- **Evidência:** `evidence/logs/gate-typecheck.log`, `evidence/logs/gate-build.log`.
- **Reprodução:** `pnpm typecheck`; `pnpm build`.
- **Impacto:** impede artefato de release; invalida validação E2E contra a árvore atual.
- **Correção:** concluir a refatoração do `Sidebar` (definir/importar `SidebarNavItems`, remover imports mortos). **Atenção:** o arquivo é trabalho em andamento do usuário; não deve ser sobrescrito por agente.
- **Aceite:** `pnpm typecheck` e `pnpm build` exit 0 em árvore limpa.

### F-02 — `lint` falha com 14 erros

- **Severidade:** Bloqueador
- **Esperado:** `pnpm lint` exit 0.
- **Observado:** exit 1; 60 problemas (14 erros, 46 avisos). Erros incluem `no-unused-vars` em parâmetros `e` (4 arquivos), imports não usados no `Sidebar.tsx` e `no-constant-binary-expression` em `Sidebar.tsx:251`.
- **Evidência:** `evidence/logs/gate-lint.log`.
- **Reprodução:** `pnpm lint`.
- **Impacto:** portão de CI vermelho.
- **Correção:** remover imports/parâmetros mortos; corrigir expressão constante; tratar avisos `any` conforme política.
- **Aceite:** `pnpm lint` exit 0.

### F-03 — `format:check` falha em 4 arquivos, incluindo um artefato de auditoria

- **Severidade:** Bloqueador
- **Esperado:** `pnpm format:check` exit 0.
- **Observado:** exit 1; `.impeccable/hook.cache.json`, `apps/web/src/components/AuthCompactUser.tsx`, `apps/web/src/components/Sidebar.tsx`, `RBAC_AUDIT_REPORT.md`.
- **Evidência:** `evidence/logs/gate-format.log`.
- **Reprodução:** `pnpm format:check`.
- **Impacto:** portão de CI vermelho; notavelmente um relatório de auditoria não versionado derruba o próprio gate.
- **Correção:** `pnpm format`; remover `RBAC_AUDIT_REPORT.md` não versionado do escopo versionado ou formatá-lo.
- **Aceite:** `pnpm format:check` exit 0.

### F-04 — Vulnerabilidade alta em `react-router` (ReDoS)

- **Severidade:** Bloqueador
- **Esperado:** zero vulnerabilidades de severidade alta.
- **Observado:** 4 vulnerabilidades (3 moderadas, 1 alta): `react-router` ReDoS em `matchPath`/`matchRoutes` (GHSA-x8j4-g9rr-8j87), versões vulneráveis `>=6.0.0 <7.18.3`, patch `>=7.18.3`.
- **Evidência:** `evidence/logs/gate-audit.log`.
- **Reprodução:** `pnpm audit`.
- **Impacto:** risco de DoS por entrada de rota maliciosa; política de release normalmente barra alta severidade.
- **Correção:** atualizar `react-router` para `>=7.18.3`; revalidar build/E2E.
- **Aceite:** `pnpm audit` sem vulnerabilidades altas.

### F-05 — E2E falha em massa e rodou contra `dist/` desatualizado

- **Severidade:** Bloqueador
- **Esperado:** suíte E2E verde contra build da árvore atual.
- **Observado:** exit 1; 14 passaram, 61 falharam, 101 pulados (11,6 min). Taxonomia dominante: 32× `Timeout: 5000ms`, 28× `element(s) not found`, 26× `expect(locator).toBeVisible() failed`, 10× `locator.click` timeout 30s, 8× violação de strict-mode em `getByRole('button', { name: /^Entrar$|^Sign in$/i })` resolvendo 2 elementos.
- **Evidência adicional:** `GET /api/me` retorna **404** no `dist/` de host, mas **401** na API Docker `:3002` — confirma divergência entre `dist/` local e imagem do container. O `webServer` do Playwright sobe `node apps/api/dist/index.js`, ou seja, artefato antigo.
- **Evidência:** `evidence/logs/gate-e2e.log` (2325 linhas).
- **Reprodução:** `pnpm test:e2e` após `pnpm build` (necessário corrigir F-01 antes).
- **Impacto:** não há prova de regressão funcional contra a árvore v0.2.0; parte das falhas pode ser artefato obsoleto, parte pode ser defeito real.
- **Correção:** corrigir F-01, reconstruir `dist/` a partir da árvore atual, reexecutar E2E; normalizar seletores ambíguos (`getByRole` com 2 matches).
- **Aceite:** `pnpm test:e2e` exit 0 contra build fresco; zero timeouts de 5s por elemento ausente.

### F-06 — Rate limiting não cobre rotas de plugins filhos

- **Severidade:** Alta (defesa em profundidade, não bypass de auth)
- **Esperado:** limite global aplicado a todas as rotas de negócio.
- **Observado:** rajada de 1300 requisições em rota de plugin retornou 1300 respostas sem throttling; `/health` e `/api/tools` expõem cabeçalhos de rate limit, as rotas filhas de `registerSettingsRoutes`/`registerFeatureRoutes` não. `RATE_LIMIT_MAX` default 1200/min, sem override de container; `TRUST_PROXY=127.0.0.1,::1`; sem `skip`/`allowList`; apenas `/health/live` opta fora (`server.ts:539`).
- **Evidência:** `evidence/logs/security-ratelimit.log`; `apps/api/src/server.ts:226`; `apps/api/src/settings-routes.ts:39`.
- **Reprodução:** `for i in $(seq 1 1300); do curl -s -o /dev/null -w "%{http_code}\n" ...; done` contra rota de settings plugin.
- **Impacto:** superfície de abuso/DoS em endpoints autenticados; não permite acesso indevido.
- **Correção:** aplicar `rateLimit` no escopo do plugin pai ou via hook global `onRequest` que cubra rotas registradas por plugin.
- **Aceite:** rajada acima do limite retorna `429` nas rotas de plugin.

### F-07 — Guard SSRF presente mas não conectado

- **Severidade:** Média
- **Esperado:** validação SSRF em qualquer fetch para URL fornecida pelo usuário.
- **Observado:** `apps/api/src/security/ssrf-guard.ts` existe, mas não há chamador não-teste. URLs de túnel são hardcoded, o que reduz exposição atual.
- **Evidência:** `apps/api/src/security/ssrf-guard.ts`; busca de chamadores (apenas testes).
- **Reprodução:** `grep -rn "ssrf-guard\|validateSsrf\|assertSafeUrl" apps/api/src --include=*.ts` (fora de `__tests__`).
- **Impacto:** defesa não exercitada; risco latente se novas rotas aceitarem URLs.
- **Correção:** ligar o guard ao cliente HTTP de saída ou documentar explicitamente que não há fetch de URL arbitrária.
- **Aceite:** todo fetch de URL de usuário passa pelo guard, com teste de execução.

### F-08 — Inconsistência de health check público/protegido

- **Severidade:** Baixa
- **Esperado:** nomenclatura/classificação consistente.
- **Observado:** `GET /health` 200 público, `GET /api/health` 401 sem sessão.
- **Evidência:** `evidence/logs/security-probes.log`.
- **Impacto:** confusão operacional em probes/monitoramento; não é falha de segurança.
- **Correção:** alinhar (`/health/live` público, `/api/health` protegido) e documentar.
- **Aceite:** matriz de rotas documentada e batendo com a execução.

### F-09 — Versão e changelog não refletem v0.2.0

- **Severidade:** Alta
- **Esperado:** versão bumpada e changelog com entrada v0.2.0.
- **Observado:** raiz/api/web `0.1.2`, `packages/*` `0.1.0`; `CHANGELOG.md` topo `[0.1.2]`; sem entrada v0.2.0; sem tag v0.2.0.
- **Evidência:** `package.json`s; `CHANGELOG.md`; `git tag`.
- **Impacto:** release ambígua; impossível rastrear o que mudou.
- **Correção:** bump semântico coerente, entrada de changelog com breaking changes e rollback.
- **Aceite:** versão `0.2.0` consistente + changelog + tag.

### F-10 — Sem wizard de setup/onboarding

- **Severidade:** Decisão de produto
- **Esperado:** (a definir) fluxo de setup inicial.
- **Observado:** zero ocorrências de "wizard" em `apps/web/src` e `apps/api/src`; nenhuma rota de setup/onboarding em `App.tsx`.
- **Evidência:** busca estática.
- **Impacto:** se v0.2.0 promete onboarding, é lacuna de escopo; se não promete, é decisão a registrar.
- **Correção:** decidir escopo; se entrar, especificar e implementar.
- **Aceite:** decisão registrada (implementar ou remover do escopo).

### F-11 — Sem migrate automático no startup de container

- **Severidade:** Alta
- **Esperado:** deploy aplica migrations de forma controlada.
- **Observado:** nenhum `command`/`entrypoint` de compose roda migrate; `apps/api/Dockerfile` usa `CMD ["node","dist/index.js"]`. Migrations funcionam quando executadas manualmente.
- **Evidência:** `infra/docker-compose*.yml`; `apps/api/Dockerfile`; `migration-isolated.log`.
- **Impacto:** risco de schema defasado em deploy; upgrade v0.1.x→v0.2.0 não testado (R-29).
- **Correção:** job de migration versionado no pipeline/deploy, com ordem e rollback.
- **Aceite:** deploy aplica 11 migrations em ordem a partir de DB v0.1.x populado, com verificação.

### F-12 — `infra/configs/*` morto

- **Severidade:** Baixa
- **Esperado:** configs referenciados pelos compose.
- **Observado:** `infra/configs/{nginx,postgres,redis,rustfs,cloudflared}` não são montados por nenhum compose nem referenciados no Makefile.
- **Evidência:** `infra/docker-compose*.yml`; `Makefile`.
- **Impacto:** manutenção enganosa; configs editados sem efeito.
- **Correção:** remover ou montar explicitamente; documentar.
- **Aceite:** nenhum arquivo de config órfão.

### F-13 — Artefatos não versionados quebram gates e poluem o repositório

- **Severidade:** Média
- **Esperado:** árvore limpa ou arquivos temporários ignorados.
- **Observado:** `104 M`, `59 ??`, `1 A`, `1 D`; arquivos soltos como `apps/api/src/storage-routes.ts.bak`, `.tmp`, `RBAC_AUDIT_REPORT.md`, `RELATORIO_FINAL.md`, `debug_storage.mjs`, `test_roles_verify.ts`; `RBAC_AUDIT_REPORT.md` ainda derruba `format:check`.
- **Evidência:** `evidence/git-status-before.txt`.
- **Impacto:** confusão de estado; portões falsamente vermelhos; risco de commitar lixo.
- **Correção:** `.gitignore` para artefatos de agente/temporários; remover `.bak`/`.tmp`.
- **Aceite:** `git status` sem arquivos temporários; `format:check` exit 0.

### F-14 — Suítes de integração de banco puladas (29 testes) não provam persistência real

- **Severidade:** Média
- **Esperado:** testes de integração de DB executados como parte da prova.
- **Observado:** 29 testes pulados; suítes `phase1b2-postgres-integration.test.ts`, `phase1b3-postgres-rbac.test.ts`, `raffle-postgres.test.ts`, `storage-integration.test.ts` puladas. Persistência real foi provada por teste isolado manual (R-17/R-19), não por essas suítes.
- **Evidência:** `evidence/logs/gate-test-nocache.log`; `persistence-isolated.log`; `backup-restore-isolated.log`.
- **Impacto:** cobertura de DB real depende de ambiente; CI pode passar "verde" sem exercitar Postgres.
- **Correção:** habilitar DB de teste efêmero no CI para essas suítes.
- **Aceite:** suítes de integração executam contra DB efêmero em CI.

### F-15 — Aviso Fastify FSTWRN004 recorrente

- **Severidade:** Baixa
- **Esperado:** registro de handler sem aviso.
- **Observado:** `FastifyWarning FSTWRN004` (errorHandler sobrescrito no mesmo escopo) repete na saída dos testes de API.
- **Evidência:** `evidence/logs/gate-test-nocache.log`.
- **Impacto:** ruído; possível comportamento de erro inconsistente.
- **Correção:** reestruturar escopo do `errorHandler`.
- **Aceite:** sem FSTWRN004.

---

## 6. Resultados de comandos

Todas as execuções locais com código de saída real e log em disco.

| Comando                                 | Exit   | Resultado                                                            | Log                           |
| --------------------------------------- | ------ | -------------------------------------------------------------------- | ----------------------------- |
| `pnpm typecheck`                        | **2**  | 10 erros em `Sidebar.tsx`                                            | `gate-typecheck.log`          |
| `pnpm lint`                             | **1**  | 60 problemas (14 erros, 46 avisos)                                   | `gate-lint.log`               |
| `pnpm format:check`                     | **1**  | 4 arquivos                                                           | `gate-format.log`             |
| `pnpm build`                            | **2**  | 10/11 tasks ok; `@meetstack/web#build` falha                         | `gate-build.log`              |
| `pnpm test` (cacheado)                  | 0      | `Cached: 19 cached, 20 total` — **inválido como prova**              | `gate-test.log`               |
| `pnpm test` (sem cache)                 | **0**  | `Cached: 0 cached, 20 total`; 20/20 tasks; 388 aprovados, 29 pulados | `gate-test-nocache.log`       |
| `make orchestration-test`               | **0**  | 38/38                                                                | `gate-orchestration.log`      |
| `pnpm audit`                            | **≠0** | 4 vulns (3 moderadas, 1 alta)                                        | `gate-audit.log`              |
| `pnpm test:e2e`                         | **1**  | 14 passaram, 61 falharam, 101 pulados                                | `gate-e2e.log`                |
| Aplicação de migrations (DB isolado)    | **0**  | 11 migrations aplicadas                                              | `migration-isolated.log`      |
| Reexecução de migrations (idempotência) | **0**  | sem erro                                                             | `migration-isolated.log`      |
| Introspecção de tabelas                 | **0**  | 39 tabelas                                                           | `migration-tables.log`        |
| Persistência após restart               | **0**  | 1 linha antes/depois; `restart_exit=0`                               | `persistence-isolated.log`    |
| `pg_dump -Fc`                           | **0**  | dump gerado                                                          | `backup-restore-isolated.log` |
| `pg_restore` em DB limpo                | **0**  | 39 tabelas + linha-prova                                             | `backup-restore-isolated.log` |
| `pg_restore` em DB populado             | **1**  | duplicatas (esperado)                                                | `backup-restore-isolated.log` |
| Sondas de segurança (401/200)           | —      | matriz conforme esperado                                             | `security-probes.log`         |
| Rajada de rate limit (1300)             | —      | 1300/1300 sem throttle                                               | `security-ratelimit.log`      |

**Síntese:** portões verdes — `test` (sem cache) e `orchestration-test`. Portões vermelhos — `typecheck`, `lint`, `format:check`, `build`, `audit`, `test:e2e`.

---

## 7. Auditorias transversais

### 7.1 Infraestrutura (Docker/persistência)

- Compose base e overlays `dev`/`prod` renderizam com exit 0 e `NODE_ENV` correto.
- Pilha viva saudável, não tocada: `meetstack-web` 3000→8080, `meetstack-api` 3002→3001, `meetstack-tunnel` 2000, `meetstack-postgres`, `meetstack-redis`, `meetstack-rustfs`.
- `infra/configs/*` morto (F-12).
- Migrate não integrado ao startup (F-11).

### 7.2 Regressão funcional (Core + 5 módulos)

- Rotas inventariadas: apresentações 20, sorteio 9, quiz ~25, word-cloud ~24, interações 9, mascot-racer 3, CRM 26. Manifestos todos `0.1.0`.
- Auth por rota: todas as rotas protegidas retornam 401 sem sessão; públicas mínimas e deliberadas.
- **Limitação:** regressão funcional E2E bloqueada por F-01/F-05; nenhum módulo tem prova de execução de ponta a ponta contra a árvore atual.

### 7.3 Segurança negativa

- Cookie forjado rejeitado; 401 consistente em 12 rotas protegidas; cabeçalhos de segurança presentes (CSP, COOP/CORP, HSTS, X-Frame-Options SAMEORIGIN, nosniff).
- CORS: preflight de `evil.example` retorna 401 com `access-control-allow-credentials: true` — sem liberar origem maliciosa observada.
- IDOR: sondagens retornaram apenas caminhos de erro (400/401/500/503), sem exposição de dados.
- Rate limit: lacuna em rotas de plugin (F-06).
- SSRF guard não ligado (F-07).
- Zip guard ligado (R-08), sem teste adversarial de execução.

### 7.4 Fontes de dados

- **PostgreSQL:** migrations limpas e idempotentes; persistência e backup/restore validados em isolamento.
- **Redis:** adaptadores presentes; sem teste de execução dedicado nesta rodada (nenhuma prova de cache/presença além da configuração).
- **RustFS/S3:** rotas de storage retornam 401 sem sessão; sem teste de upload/download real nesta rodada.
- **Filesystem / in-memory:** fallbacks em memória existem como padrão (política do projeto); não exercitados por teste dedicado.

### 7.5 Validade de benchmarks

- Não foram executados testes de carga contra ambientes ativos ou de terceiros (proibido pelo escopo). Nenhuma meta de performance foi inventada.
- Existe suíte `layer1-hardening-load` no repositório, mas sem execução de carga registrada nesta auditoria; qualquer número de performance seria não verificado.

### 7.6 Planejamento vs realidade (v0.2.x)

- Relatórios de fase anteriores são internamente contraditórios: `QUALITY_GATES.md` traz sumário PASS com portões `⏳ Pendente`; `CONSOLIDATED_VALIDATION_REPORT.md` alega tudo PASS; `FINAL_VALIDATION.md` (1b.3) alega typecheck/build PASS — **contrariados** por execuções independentes (exit 2). O próprio documento lista reservas e 47 falhas de teste pré-existentes.
- Conclusão: o planejamento declarado não corresponde à realidade executada. Apenas códigos de saída reais foram usados neste relatório.

### 7.7 Prontidão técnica de release

- **Migrations/ordem:** 11 arquivos `0000`…`0010`; aplicam em ordem; sem teste de upgrade sobre DB v0.1.x populado (R-29).
- **Compatibilidade de dados:** backup/restore ok; ordem de upgrade não provada.
- **Variáveis de ambiente:** `.env.example` com 31 chaves; sem diff explícito v0.1.2→v0.2.0.
- **Instalação/upgrade:** não testados como caminho de usuário final.
- **Rollback:** não documentado (R-30).
- **Breaking changes:** não documentados.
- **Consistência de versão:** falha (F-09).
- **Changelog:** ausente para v0.2.0 (F-09).
- **Docs de auth/bootstrap/permissões:** matriz de rotas existe em código; documentação de operador não consolidada.
- **CI/build/publish:** workflows presentes; portões locais vermelhos indicam CI vermelho se executar os mesmos comandos.
- **Arquivos locais não versionados:** vários (F-13).

---

## 8. Contagem consolidada por estado

| Dimensão      | Implementado | Parcial | Não implementado | Não aplicável |
| ------------- | ------------ | ------- | ---------------- | ------------- |
| Implementação | 23           | 5       | 2                | 0             |

| Dimensão  | Validado em execução | Evidência apenas estática | Falhou na validação | Bloqueado por ambiente | Não executado |
| --------- | -------------------- | ------------------------- | ------------------- | ---------------------- | ------------- |
| Validação | 10                   | 12                        | 7                   | 0                      | 1             |

---

## 9. Pendências priorizadas

### 9.1 Bloqueadores de release (impedem GO)

1. **Corrigir `Sidebar.tsx`** (F-01/F-02/F-03): concluir refatoração, remover imports mortos, definir `SidebarNavItems`. É trabalho em andamento do usuário — requer conclusão humana/coordenada, não sobrescrita por agente.
2. **Aplicar patch `react-router >=7.18.3`** (F-04) e revalidar.
3. **Reexecutar todos os portões em árvore limpa** (`typecheck`, `lint`, `format:check`, `build`) até exit 0.
4. **Reconstruir `dist/` e reexecutar E2E** contra build fresco (F-05); normalizar seletores ambíguos.
5. **Bump de versão + changelog v0.2.0** com breaking changes e rollback (F-09/R-30).

### 9.2 Pendências de v0.2.0

6. **Fechar lacuna de rate limit** em rotas de plugin (F-06).
7. **Definir e integrar migrate no deploy** (F-11) e **testar upgrade v0.1.x→v0.2.0** sobre DB populado (R-29).
8. **Habilitar suítes de integração de DB no CI** (F-14) para não depender de validação manual.
9. **Documentar matriz de rotas/health** e alinhar `/health` vs `/api/health` (F-08).

### 9.3 Melhorias futuras

10. Ligar `ssrf-guard` ao cliente HTTP de saída (F-07).
11. Teste adversarial de zip/import (R-08).
12. Corrigir `FastifyWarning FSTWRN004` (F-15).
13. `.gitignore` e limpeza de artefatos não versionados (F-13).
14. Remover ou montar `infra/configs/*` (F-12).

### 9.4 Decisões de produto

15. **Wizard de setup/onboarding** (F-10): implementar ou remover formalmente do escopo v0.2.0.
16. Definir metas de performance antes de qualquer benchmark (7.5).

---

## 10. Veredito de release

### **NO-GO**

Justificativa: quatro portões obrigatórios falham por código de saída real (`typecheck` 2, `lint` 1, `format:check` 1, `build` 2), a suíte E2E falha (`exit 1`), há uma vulnerabilidade alta sem patch (`react-router`), e a versão/changelog não refletem v0.2.0. A base técnica é sólida (testes sem cache, migrations, persistência, backup/restore, IAM/RBAC), mas o produto não paga os próprios portões.

**Caminho para GO WITH RESERVATIONS:** concluir o `Sidebar.tsx`, patch `react-router`, reexecutar os quatro portões até exit 0, reconstruir `dist/` e obter E2E verde, bumpar versão e publicar changelog com rollback. Os itens 9.2 podem ir como reservas documentadas; 9.3 fica para depois.

**Para GO pleno:** adicionalmente fechar rate limit (F-06), integrate migrate + teste de upgrade (F-11/R-29) e CI com DB efêmero (F-14).

---

## 11. Anexos — caminhos de evidência

```
docs/releases/v0.2.0/
├── readiness-report.md            (este documento)
└── evidence/
    ├── audit-date.txt             (2026-12-13T15:43:44-03:00)
    ├── git-head-before.txt        (d5a9c505238ffadd5ac907e0ac35657b4b540f9e)
    ├── git-status-before.txt      (162 linhas de status)
    └── logs/
        ├── compose-base.yml
        ├── gate-typecheck.log
        ├── gate-lint.log
        ├── gate-format.log
        ├── gate-build.log
        ├── gate-test.log          (execução cacheada — descartada como prova)
        ├── gate-test-nocache.log  (evidência que vale)
        ├── gate-orchestration.log
        ├── gate-audit.log
        ├── gate-e2e.log
        ├── migration-isolated.log
        ├── migration-tables.log
        ├── persistence-isolated.log
        ├── backup-restore-isolated.log
        ├── security-probes.log
        └── security-ratelimit.log
```

**Nota de escopo:** nenhum arquivo de aplicação, infraestrutura, lockfile ou configuração versionada foi modificado. A árvore de trabalho permanece como estava no início da auditoria. Containers/redes/volumes de auditoria foram removidos; a pilha viva do MeetStack não foi tocada.
