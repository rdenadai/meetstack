# Findings Register — MeetStack v0.2.x (Fase 1A)

**Checkpoint Atualizado:** Fase 1B.2 Concluída (2026-12-11) — Veja `phase-1b.2/IMPLEMENTATION_REPORT.md`, `phase-1b.2/INDEPENDENT_AUDIT.md` e `phase-1b.2/FINAL_VALIDATION.md`.  
**Commit Base:** `d5a9c505238ffadd5ac907e0ac35657b4b540f9e` (`main`, `package.json` raiz `0.1.2`)  
**Auditores:** Antigravity (`a1`), Bit-OpenCode (`a5`, `FREE_ONLY`), Rover-Claude (`a4`)  
**Referências:** OWASP Top 10:2021, OWASP API Security Top 10:2023, OWASP ASVS 4.0.3, CWE  
**Legenda de Status:** `CLOSED` | `PARTIAL` | `CONFIRMED` | `PARTIALLY_CONFIRMED` | `FALSE_POSITIVE` | `NOT_REPRODUCED` | `NOT_TESTED` | `BLOCKED`

---

## 1. Sumário Quantitativo (Atualizado Pós-Fase 1B.2)

| Classificação                                         | Quantidade | IDs                                                                                                                                                                                                                                                              |
| ----------------------------------------------------- | ---------: | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **CLOSED (Fases 1B.1 + 1B.2.0)**                      |         14 | `F-001`, `F-003`_, `F-006` (hardening direto `CSP sandbox`), `F-007`_, `F-009` (IP pinning + maxBytes), `F-010` (EOCD exato + limites reais), `F-012`, `F-013`, `F-014`, `F-015`, `F-016`*, `F-017`, `F-018` (`trustProxy`), `F-021` (portas E2E + ESLint limpo) |
| **PARTIAL (IAM pronto em 1B.2 / Fechamento em 1B.3)** |          2 | `F-002` (`request.auth` populado server-side; eliminação final de dev headers em `1B.3`), `F-011` (`requireAdmin` aceita sessão IAM `admin` + CSRF; remoção final de `MEETSTACK_ADMIN_TOKEN` em `1B.3`)                                                          |
| **OPEN / CONFIRMED (Fases Futuras)**                  |          5 | `F-004` (`1B.3`), `F-005` (`1B.3`), `F-008` (`1C`), `F-019` (`1D`), `F-020` (`1D`)                                                                                                                                                                               |
| **PARTIALLY_CONFIRMED (Fases Futuras)**               |          2 | `F-022` (`1D`/`1E`), `F-023` (`1C`)                                                                                                                                                                                                                              |
| **FALSE_POSITIVE**                                    |          1 | `F-024` (vazamento de `speakerNotes` em `publicDeck`)                                                                                                                                                                                                            |
| **NOT_TESTED (Runtime/Carga)**                        |          1 | `F-025` (carga real HTTP+WebSocket 300–500 conexões — `1E`)                                                                                                                                                                                                      |

_\* `F-003`, `F-007` e `F-016` fechados com `hostToken` / `requireAdmin` (já compatível com sessão IAM) e receberão integração final de permissões RBAC na Fase `1B.3`._

---

## 2. Registro Detalhado de Findings

### F-001 — Credenciais de Infraestrutura Impressas em Logs de Startup (`R-02`)

- **Categoria:** Secret Exposure / Logging Security (OWASP A09:2021 / CWE-532)
- **Severidade:** **CRÍTICO**
- **Arquivo / Linha:** `apps/api/src/index.ts:27-33`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED` (Exploração confirmada por leitura direta)
- **Evidência:** `console.error("[DEBUG1] env.DATABASE_URL:", env.DATABASE_URL)`, `env.REDIS_URL`, `env.S3_ACCESS_KEY_ID`, `env.S3_SECRET_ACCESS_KEY`.
- **Cenário de Reprodução:** Iniciar `apps/api` ou inspecionar `docker logs meetstack-api`.
- **Pré-condições:** Acesso a stdout/stderr do container ou agregador de logs.
- **Impacto:** Exposição imediata de senha do PostgreSQL, Redis e segredo S3/RustFS.
- **Correção Proposta:** Remover linhas `[DEBUG1]`; logar apenas flags booleanas (`configured: true/false`) e aplicar redação obrigatória no logger Fastify/Pino.
- **Dependências:** Nenhuma.
- **Teste de Regressão:** Teste unitário garantindo que startup não emite URLs com credenciais ou `S3_SECRET_ACCESS_KEY`.
- **Fase Responsável:** `1B.1`

### F-002 — Confiança Cega em Headers Forjáveis de Identidade, Papel e Internal Tester (`R-01`)

- **Categoria:** Broken Access Control / Privilege Escalation (OWASP A01:2021 / API5:2023 / CWE-290)
- **Severidade:** **CRÍTICO**
- **Arquivo / Linha:** `apps/api/src/feature-guard.ts:23-39`, `apps/api/src/realtime.ts:45`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED` (Exploração confirmada)
- **Evidência:** `extractFeatureContext` lê `x-workspace-id`, `x-user-id`, `x-user-role` diretamente do cliente. Ainda pior, `isInternalTester` (linhas 34–38) concede elevação se `x-user-role: internal_tester` ou (`x-internal-tester: true` + `x-user-role: admin`), inclusive em `NODE_ENV=production`.
- **Cenário de Reprodução:** `curl -H "x-user-role: internal_tester" -H "x-workspace-id: alvo" ...` ou conexão Socket.IO com header/role forjado.
- **Pré-condições:** Acesso de rede à API.
- **Impacto:** Bypass de feature flags `INTERNAL_ONLY`, acesso entre workspaces e escalação arbitrária de papel.
- **Correção Proposta:** Derivar identidade/papel/workspace exclusivamente de sessão autenticada server-side; ignorar e descartar headers `x-user-*` e `x-internal-tester`.
- **Dependências:** Arquitetura de Identidade (`1B.2`) e RBAC (`1B.3`).
- **Teste de Regressão:** Testes negativos enviando `x-user-role: admin` e `x-internal-tester: true` recebendo `401`/`403`.
- **Fase Responsável:** `1B.3` (mitigação parcial de `x-internal-tester` já em `1B.1`)

### F-003 — Eventos Socket.IO de Palco (`pointer`, `blackout`, `poll_toggle`) Sem Autorização Real (`R-01` / `NEW-08`)

- **Categoria:** WebSocket Broken Authorization (OWASP A01:2021 / CWE-862)
- **Severidade:** **CRÍTICO**
- **Arquivo / Linha:** `apps/api/src/realtime.ts:309-314` (`POINTER` / `presentation:pointer`), `apps/api/src/realtime.ts:345-349` (`presentation:blackout`), `apps/api/src/realtime.ts:352-363` (`presentation:poll_toggle`)
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED` (Exploração confirmada)
- **Evidência:** `presentation:pointer` e `presentation:blackout` fazem broadcast para toda a sala sem nenhuma checagem de papel/token. `presentation:poll_toggle` aceita `auth.role === "stage"` (forjável no handshake por qualquer cliente) e chama `service.togglePoll(code, data, auth.hostToken, true)`.
- **Cenário de Reprodução:** Participante da plateia emite `socket.emit("presentation:blackout", { isBlackout: true })` pelo DevTools.
- **Pré-condições:** Código público de 6 caracteres (exposto no QR Code do telão).
- **Impacto:** Sabotagem trivial ao vivo no palco (tela preta, laser arbitrário, abertura/fechamento de enquetes).
- **Correção Proposta:** Exigir sessão de host autenticada/validada no handshake (`hostToken` verificado ou sessão RBAC `presentations.operate`) para `pointer`, `blackout` e `poll_toggle`, com rate limit por socket.
- **Dependências:** Nenhuma para `hostToken` (`1B.1`); integração RBAC completa em `1B.3`.
- **Teste de Regressão:** Teste de integração Socket.IO verificando que socket `audience` é rejeitado ao emitir `blackout`, `pointer` e `poll_toggle`.
- **Fase Responsável:** `1B.1` + `1B.3`

### F-004 — Rotas CRUD e Exportação CSV de CRM Totalmente Sem Autenticação (`NEW-01`)

- **Categoria:** Broken Access Control / PII Exposure (OWASP API1:2023 / API3:2023 / CWE-306)
- **Severidade:** **CRÍTICO**
- **Arquivo / Linha:** `apps/api/src/crm-routes.ts:22,112,118` (27 rotas no arquivo)
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED` (Exploração confirmada quando feature `crm` está habilitada)
- **Evidência:** Nenhuma rota em `crm-routes.ts` chama `requireAdmin` ou valida sessão; escopo depende unicamente de `x-workspace-id` (default `"default"`). `GET /api/crm/contacts/export-csv` e `POST /api/crm/contacts/import-csv` expõem/injetam PII.
- **Pré-condições:** Feature `crm` habilitada (ou bypass de `INTERNAL_ONLY` via `F-002`).
- **Impacto:** Exfiltração ou corrupção completa de contatos, organizações e patrocínios.
- **Correção Proposta:** Exigir autenticação + permissão RBAC administrativa/CRM em todas as rotas de `crm-routes.ts`.
- **Dependências:** `1B.2` / `1B.3` (hardening emergencial via `requireAdmin` em `1B.1` se CRM for ativado).
- **Teste de Regressão:** Teste de integração retornando `401` sem sessão autenticada em `/api/crm/*`.
- **Fase Responsável:** `1B.1` + `1B.3`

### F-005 — Gestão de Quiz e Word Cloud Sem Autenticação Server-Side (`NEW-02` / `R-01`)

- **Categoria:** Broken Function Level Authorization (OWASP API5:2023 / CWE-306)
- **Severidade:** **CRÍTICO**
- **Arquivo / Linha:** `apps/api/src/quiz-routes.ts:17-18`, `apps/api/src/word-cloud-routes.ts:14-15,64-160`, `apps/api/src/server.ts:342` (`POST /api/sessions`)
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED` (Exploração confirmada)
- **Evidência:** Criação, edição, publicação, arquivamento e exclusão de quizzes e word clouds usam apenas `x-workspace-id` sem sessão autenticada. `word-cloud-routes.ts` não possui nenhuma checagem de admin.
- **Cenário de Reprodução:** `DELETE /api/wordcloud/:id` ou `POST /api/quizzes` sem credenciais.
- **Impacto:** Qualquer pessoa na rede/internet pode apagar ou alterar quizzes e nuvens de palavras de qualquer workspace.
- **Correção Proposta:** Proteger todas as rotas de gestão/operação atrás da camada de autenticação (`1B.2`) e RBAC (`1B.3`), mantendo apenas endpoints `/api/public/*` e join de participantes abertos.
- **Dependências:** `1B.2` e `1B.3`.
- **Teste de Regressão:** Matriz positiva/negativa para cada endpoint de Quiz e Word Cloud.
- **Fase Responsável:** `1B.3`

---

### F-006 — CSP Permissiva (`unsafe-eval`, `unsafe-inline`, `frame-ancestors *`) em Decks Importados (`NEW-03`)

- **Categoria:** XSS / Clickjacking (OWASP A03:2021 / A05:2021 / CWE-79 / CWE-1021)
- **Severidade:** **ALTO**
- **Arquivo / Linha:** `apps/api/src/presentation-import-routes.ts:867`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED` (Exploração confirmada)
- **Evidência:** Header CSP servido com `default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; ...; frame-ancestors *`.
- **Impacto:** Execução de script malicioso em deck importado (Slidev/HTML) na mesma origem do painel/controle remoto (roubo de sessão/tokens) + clickjacking irrestrito.
- **Correção Proposta:** Servir conteúdo de deck em sandbox isolado (`sandbox` iframe ou origem dedicada sem cookies), remover `unsafe-eval` e restringir `frame-ancestors 'self'`.
- **Fase Responsável:** `1B.1`

### F-007 — Exposição de Slides Futuros em `GET /api/presentations/:code/deck` (`R-05`)

- **Categoria:** Broken Object Property / Information Disclosure (OWASP API3:2023 / CWE-200)
- **Severidade:** **ALTO**
- **Arquivo / Linha:** `apps/api/src/presentation-routes.ts:152-154`, `modules/live-presentations/src/application/live-presentation-service.ts:384-394`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED` (Exploração confirmada)
- **Evidência:** `publicDeck` remove `notes` e filtra `links` liberados, porém retorna **todos os slides do deck** (`record.deck.slides.map(...)`), incluindo slides futuros ainda não exibidos.
- **Impacto:** Plateia obtém spoilers de toda a palestra via chamada simples ao endpoint público.
- **Correção Proposta:** Separar o contrato de **Stage Deck** (autenticado/autorizado para cache offline no telão) do **Audience Public Deck** (expondo apenas slides `<= currentSlideIndex`, ou apenas o slide atual).
- **Fase Responsável:** `1B.1` (separação de payload) + `1B.3` (autorização de palco)

### F-008 — Persistência Efêmera de 7 Estados Críticos em `/tmp/meetstack-data/*.json` Sem Volume Docker + Word Cloud/CRM em Memória (`R-03`)

- **Categoria:** Data Integrity / Persistence (CWE-459)
- **Severidade:** **ALTO**
- **Arquivo / Linha:** `apps/api/src/server.ts:112,123,134,226,238,242,257`, `docker-compose.yml:183-189`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED`
- **Evidência:** 7 arquivos JSON (`features-state.json`, `module-settings.json`, `settings-state.json`, `mascot-racer.json`, `quizzes.json`, `quiz-sessions.json`, `word-clouds.json`) gravados em `/tmp/meetstack-data` via `fs.writeFileSync` sem volume persistente no `docker-compose.yml`, embora tabelas Drizzle de Quiz já existam em `packages/core/src/db/schema.ts`. Sessões ativas de Word Cloud e CRM vivem apenas em RAM.
- **Impacto:** Recriação de container ou OOM apaga quizzes, sessões, corridas, configurações e feature flags.
- **Correção Proposta:** Migrar persistência para PostgreSQL (Drizzle repositories) e Redis para estado efêmero de sessão, com migração automática dos JSONs existentes.
- **Fase Responsável:** `1C`

### F-009 — Proteção SSRF em Importação Remota Baseada Apenas em Prefixo de Hostname

- **Categoria:** SSRF (OWASP A10:2021 / CWE-918)
- **Severidade:** **ALTO**
- **Arquivo / Linha:** `apps/api/src/presentation-import-routes.ts:49-62`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED` (Hipótese técnica validada por código)
- **Evidência:** Validação bloqueia prefixos de string (`127.`, `10.`, `192.168.`, `localhost`, etc.) antes da resolução DNS; vulnerável a DNS rebinding, IPs decimais/octais e IPv4-mapped IPv6 (`::ffff:127.0.0.1`).
- **Correção Proposta:** Resolver DNS com `dns.lookup({ all: true })`, validar todos os IPs resolvidos contra faixas privadas/loopback/link-local/CGNAT (IPv4 e IPv6) e fixar o IP na conexão HTTP (ou desabilitar redirects não validados).
- **Fase Responsável:** `1B.1`

### F-010 — Limite de Upload de 150 MB Sem Quota ou Limite de Descompressão/Entradas ZIP

- **Categoria:** Unsafe File Upload / Resource Exhaustion (OWASP API4:2023 / CWE-400 / CWE-409)
- **Severidade:** **ALTO**
- **Arquivo / Linha:** `apps/api/src/presentation-import-routes.ts:27,656`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED`
- **Evidência:** Fetch remoto limitado a 15 MB, mas upload direto aceita `bodyLimit: 150 * 1024 * 1024` (150 MB) sem quota por usuário/IP e sem validação explícita de taxa de compressão (zip bomb) ou número máximo de arquivos extraídos em pacotes Slidev.
- **Correção Proposta:** Aplicar rate limit/quota de upload, validar número máximo de entradas, tamanho total descomprimido e rejeitar paths fora do diretório temporário (defesa explícita contra Zip Slip).
- **Fase Responsável:** `1B.1`

### F-011 — `MEETSTACK_ADMIN_TOKEN` Vazio por Padrão no Docker Compose + Comparação Não Timing-Safe em `quiz-routes.ts` (`NEW-09`)

- **Categoria:** Security Misconfiguration / Cryptographic Failure (OWASP A05:2021 / CWE-208)
- **Severidade:** **ALTO**
- **Arquivo / Linha:** `docker-compose.yml:102`, `apps/api/src/quiz-routes.ts:323,339`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED`
- **Evidência:** `MEETSTACK_ADMIN_TOKEN: ${MEETSTACK_ADMIN_TOKEN:-}` inicia vazio; em `quiz-routes.ts:323,339`, a comparação usa `token === adminToken` em vez de `timingSafeEqual` (ao contrário de `admin-auth.ts:23`).
- **Correção Proposta:** Unificar toda verificação administrativa via `admin-auth.ts` (`timingSafeEqual`) em `1B.1` e migrar para sessões IAM/RBAC + bootstrap seguro em `1B.2`/`1B.3`.
- **Fase Responsável:** `1B.1` + `1B.2`

---

### F-012 — `/health` Retorna HTTP 200 Mesmo Quando `status === "degraded"` (`R-03`)

- **Categoria:** Reliability / Healthcheck Inconsistency
- **Severidade:** **MÉDIO**
- **Arquivo / Linha:** `apps/api/src/server.ts:277-310`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED`
- **Evidência:** Retorna payload `{ status: "degraded", ... }` com HTTP `200`, enganando Docker/load balancers.
- **Correção Proposta:** Separar `/health/live` (200 se processo vivo) e `/health/ready` (ou `/health` retornando `503` quando dependência obrigatória está `unavailable`).
- **Fase Responsável:** `1B.1` / `1C`

### F-013 — `helmet` Com `contentSecurityPolicy: false` Global (`NEW-04`)

- **Categoria:** Security Misconfiguration (OWASP A05:2021)
- **Severidade:** **MÉDIO**
- **Arquivo / Linha:** `apps/api/src/server.ts:267-268`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED`
- **Correção Proposta:** Habilitar CSP restritiva padrão na API e no Nginx (`apps/web`).
- **Fase Responsável:** `1B.1`

### F-014 — `CORS_ORIGIN` Padrão `*` / Reflexão Aberta (`NEW-05`)

- **Categoria:** Security Misconfiguration (OWASP A05:2021 / CWE-942)
- **Severidade:** **MÉDIO**
- **Arquivo / Linha:** `apps/api/src/env.ts:71`, `apps/api/src/server.ts:271-274`, `docker-compose.yml:121`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED`
- **Impacto:** Incompatível com cookies `credentials: true` da Fase `1B.2` e excessivamente permissivo em produção.
- **Correção Proposta:** Allowlist explícita derivada de `PUBLIC_URL`, `LAN_URL` e `CORS_ORIGIN` (sem `*` quando credenciais/cookies estiverem ativos).
- **Fase Responsável:** `1B.1` + `1B.2`

### F-015 — Container `apps/web` (Nginx) Executa Como `root` (`NEW-06`)

- **Categoria:** Docker Security (CIS Docker Benchmark 4.1)
- **Severidade:** **MÉDIO**
- **Arquivo / Linha:** `apps/web/Dockerfile:38`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED`
- **Correção Proposta:** Migrar para `nginxinc/nginx-unprivileged:alpine` (porta `8080`, usuário não-root) com `HEALTHCHECK` atualizado.
- **Fase Responsável:** `1B.1`

### F-016 — Endpoints Públicos de Métricas e `tela.jpg` Sem Autenticação/Quota (`NEW-07`)

- **Categoria:** Information Disclosure / DoS (OWASP API4:2023)
- **Severidade:** **MÉDIO**
- **Arquivo / Linha:** `apps/api/src/presentation-routes.ts:260,270,289,295`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED`
- **Evidência:** `/api/presentations/:code/tela.jpg` (`Cache-Control: public`), `/metrics` e `/metrics.json` acessíveis sem autenticação.
- **Correção Proposta:** Restringir `/metrics` e `/metrics.json` a perfis autorizados; aplicar rate limit e cache controlado em `tela.jpg`.
- **Fase Responsável:** `1B.1` + `1B.3`

### F-017 — Vulnerabilidade Moderada em Dependência (`esbuild <=0.24.2` via `drizzle-kit`)

- **Categoria:** Supply Chain / Vulnerable Components (OWASP A06:2021)
- **Severidade:** **MÉDIO**
- **Arquivo / Linha:** `package.json` (`drizzle-kit: 0.31.11` → `esbuild <=0.24.2`, GHSA-67mh-4wv8-2f99)
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED` (`pnpm audit --audit-level=moderate`)
- **Impacto:** Afeta ambiente de desenvolvimento (`devDependencies`), não runtime de produção, mas deve ser resolvida via atualização/override controlado.
- **Fase Responsável:** `1B.1`

### F-018 — Ausência de Rate Limiting Global na API Fastify

- **Categoria:** Unrestricted Resource Consumption (OWASP API4:2023)
- **Severidade:** **MÉDIO**
- **Arquivo / Linha:** `apps/api/src/server.ts`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED`
- **Evidência:** Apenas rotas pontuais aplicam `quota(...)`; endpoints de criação de sessão, login futuro e rotas públicas não têm rate limit global por IP/chave.
- **Fase Responsável:** `1B.1` + `1B.2` (obrigatório em login/reset de senha)

---

### F-019 — Divergência de Versões Entre `package.json` (`0.1.2`), Subpacotes (`0.1.0`), `/health` (`0.1.0`) e Sidebar (`v0.1.0` / `v1.0`) (`R-10`)

- **Categoria:** Governance / Documentation Drift
- **Severidade:** **BAIXO**
- **Arquivo / Linha:** `package.json:3`, `apps/api/src/server.ts:303`, `apps/web/src/components/Sidebar.tsx:248,253-255`, `apps/web/src/components/InfrastructureStatus.tsx:141`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED`
- **Fase Responsável:** `1D`

### F-020 — Divergência de Manifesto do CRM (`available`) vs Feature Registry (`BETA` / `DISABLED`) (`R-10`)

- **Categoria:** Governance / Configuration Drift
- **Severidade:** **BAIXO**
- **Arquivo / Linha:** `modules/crm/manifest.ts:11` vs `packages/core/src/features/feature-registry.ts:61-62`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED`
- **Fase Responsável:** `1D`

### F-021 — Conflito de Porta `3001` no `playwright.config.ts` com Serviços Locais + `format:check` Incluindo Diretórios Não Rastreados

- **Categoria:** DX / Test Reliability
- **Severidade:** **BAIXO**
- **Arquivo / Linha:** `playwright.config.ts:23-25`, `package.json:16`
- **Commit:** `d5a9c50`
- **Status:** `CONFIRMED` (observado na baseline)
- **Fase Responsável:** `1D`

---

## 3. Parcialmente Confirmados, Falsos Positivos e Não Testados

| ID        | Título                                                                                       | Status                | Evidência / Motivo                                                                                                                                                                               | Fase        |
| --------- | -------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| **F-022** | Reconciliação offline do `StageView` podendo sobrescrever slide local ao reconectar (`R-05`) | `PARTIALLY_CONFIRMED` | `StageView.tsx:409-441` aplica `setSlideIndex(publicState.currentSlideIndex)` no `loadInitial`, mas sem teste de queda/reconexão real sob navegação offline local.                               | `1D` / `1E` |
| **F-023** | Perda total de estado ao recriar containers Docker (`R-03`)                                  | `PARTIALLY_CONFIRMED` | Postgres, Redis e RustFS possuem volumes (`docker-compose.yml:183-189`); o risco real afeta os 7 arquivos em `/tmp/meetstack-data/*.json` e sessões em memória (`F-008`).                        | `1C`        |
| **F-024** | Vazamento de `speakerNotes` em rotas públicas (`R-05`)                                       | `FALSE_POSITIVE`      | `live-presentation-service.ts:391` remove explicitamente `notes` (`slides.map(({ notes: _notes, ...slide }) => slide)`) e filtra `links` para `released`. Apenas slides futuros (`F-007`) vazam. | N/A         |
| **F-025** | Estabilidade sob 300–500 conexões WebSocket reais (`R-04`)                                   | `NOT_TESTED`          | Suítes atuais (`quiz-v2-load.test.ts`, `layer1-hardening-load.test.ts`) usam chamadas em memória/`app.inject`, não rede TCP/Socket.IO real.                                                      | `1E`        |
