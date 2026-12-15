# Auditoria Red Team, Supply Chain, CI/CD e Docs-vs-Code — MeetStack

- **Commit auditado:** `d5a9c505238ffadd5ac907e0ac35657b4b540f9e` (`main`, `package.json` raiz `0.1.2`)
- **Data:** 2026-12-11
- **Fase:** MeetStack v0.2.x — Phase 1A (auditoria independente)
- **Auditor:** OpenCode (Bit)
- **Modo:** somente leitura. Nenhum arquivo de aplicação foi alterado. Nenhum `.env` ou arquivo de segredo foi aberto.

---

## 1. Escopo e método

A auditoria cobre três frentes, conforme solicitado:

1. **Red Team de código** em `apps/api/src/` e `apps/web/src/` (além dos módulos que a API importa): autenticação/autorização, importação de decks (Slidev/PDF/PPTX/Google Slides/Canva), path traversal, zip slip, SSRF, XSS, vazamento de informação, cache offline e reconciliação do palco.
2. **Verificação independente** dos achados de `RISK_REGISTER.md` (R-01..R-10) e `RED_TEAM_REPORT.md` (top-8) contra o HEAD `d5a9c50`.
3. **Supply chain, CI/CD, Docker e divergência entre documentos e código.**

O método foi leitura direta do código-fonte no commit indicado, com `grep`/`sed` para localizar e confirmar cada afirmação. Cada item recebe um rótulo: **CONFIRMED**, **PARTIALLY_CONFIRMED**, **FALSE_POSITIVE** ou **INCONCLUSIVE** (quando depende de julgamento de produto ou de ambiente que o código não revela). Toda afirmação cita `arquivo:linha`.

Os benchmarks de referência foram produzidos em 2026-12-09. O commit `d5a9c50` é a consolidação de CI (PR #26), então há divergência pequena esperada. Onde ela alterou o veredito, isso está registrado.

---

## 2. Veredito executivo

| ID                       | Achado                                                                                               | Severidade  | Veredito                                                                               |
| ------------------------ | ---------------------------------------------------------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------- |
| R-01                     | Autorização derivada de cabeçalhos HTTP falsificáveis (`x-workspace-id`, `x-user-id`, `x-user-role`) | Crítico     | **CONFIRMED**                                                                          |
| R-02                     | Credenciais (DB, Redis, S3) impressas em log no startup                                              | Alto        | **CONFIRMED**                                                                          |
| R-05                     | Vazamento de notas de orador para a plateia                                                          | — / Médio   | **FALSE_POSITIVE** (notas); **PARTIALLY_CONFIRMED** (índice de slides / reconciliação) |
| R-03                     | Estado não persistido em volume Docker                                                               | Médio       | **PARTIALLY_CONFIRMED**                                                                |
| R-10                     | Versões divergentes e manifesto CRM inconsistente                                                    | Baixo       | **CONFIRMED**                                                                          |
| R-04/R-06/R-07/R-08/R-09 | Riscos de processo/julgamento                                                                        | —           | **INCONCLUSIVE** (não verificáveis só por código)                                      |
| NEW-01                   | Rotas `/api/crm/*` sem autorização real                                                              | Alto        | **CONFIRMED**                                                                          |
| NEW-02                   | Gestão de quiz e word-cloud protegida apenas por cabeçalho de workspace                              | Alto        | **CONFIRMED**                                                                          |
| NEW-03                   | CSP de deck importado com `unsafe-eval`, `unsafe-inline` e `frame-ancestors *`                       | Alto        | **CONFIRMED**                                                                          |
| NEW-04                   | `helmet` global com `contentSecurityPolicy: false`                                                   | Médio       | **CONFIRMED**                                                                          |
| NEW-05                   | CORS com origem padrão `*`                                                                           | Médio       | **CONFIRMED**                                                                          |
| NEW-06                   | Imagem web (nginx) roda como root                                                                    | Médio       | **CONFIRMED**                                                                          |
| NEW-07                   | Endpoints públicos de métricas e `tela.jpg` sem autenticação                                         | Baixo/Médio | **CONFIRMED**                                                                          |
| NEW-08                   | Eventos realtime de ponteiro/blackout sem checagem de host                                           | Médio       | **CONFIRMED**                                                                          |

Resumo: o núcleo de autorização do MeetStack hoje é **cosmético**. Qualquer cliente que consiga alcançar a API pode se declarar `host`, trocar de workspace e mutar dados, porque a identidade vem de cabeçalhos que o atacante controla. Isso transforma vários achados "médios" em caminhos de impacto real.

---

## 3. Escopo 1 — Red Team

### 3.1 Autorização baseada em cabeçalhos falsificáveis (R-01) — CONFIRMED, Crítico

`apps/api/src/feature-guard.ts:19-26`:

```ts
export function extractFeatureContext(request, options) {
  const workspaceId = readHeader(request.headers, "x-workspace-id") ?? "default";
  const userId = readHeader(request.headers, "x-user-id") ?? "anonymous";
  const role = readHeader(request.headers, "x-user-role") ?? "user";
  ...
}
```

Não há verificação de sessão, assinatura ou token. O contexto de segurança inteiro é o que o cliente enviar no cabeçalho. As consequências aparecem nos consumidores:

- `apps/api/src/realtime.ts:45` — o `role` do socket vem de `x-user-role` com default `"user"`. Quem enviar `x-user-role: host` entra como host.
- `apps/api/src/realtime.ts:677,720` — `remote_key` e `navigate` são liberados quando o socket é host, e o host é decidido por esse mesmo cabeçalho.
- `apps/api/src/crm-routes.ts:22` — todas as rotas usam apenas `x-workspace-id`; não existe `requireAdmin`.
- `apps/api/src/quiz-routes.ts:17-18` e `apps/api/src/word-cloud-routes.ts:14-15` — mesma leitura de workspace sem autenticação.

Um `curl` com `-H "x-user-role: host" -H "x-workspace-id: alvo"` é suficiente para assumir o papel de apresentador em qualquer sessão e operar o workspace de terceiros. O único ponto que ainda exige um segredo real é a comparação do token administrativo do quiz (`quiz-routes.ts:323,339`), e mesmo ela usa `===` simples, sensível a timing.

**Por que importa:** os papéis de organizador e de participante compartilham o mesmo processo e a mesma origem. A separação existente é de intenção, não de controle.

**Encaminhamento sugerido (não implementado):** derivar `workspaceId`/`userId`/`role` de uma sessão assinada (cookie `HttpOnly` ou JWT verificado no servidor) e ignorar cabeçalhos de identidade vindos de fora. Enquanto isso não existe, tratar toda escrita como pública é a leitura correta do risco.

### 3.2 Credenciais no log de startup (R-02) — CONFIRMED, Alto

`apps/api/src/index.ts:27-33`:

```ts
console.error("[DEBUG1] env.DATABASE_URL:", env.DATABASE_URL);
console.error("[DEBUG1] env.REDIS_URL:", env.REDIS_URL);
console.error("[DEBUG1] env.S3_ACCESS_KEY_ID:", env.S3_ACCESS_KEY_ID);
console.error("[DEBUG1] env.S3_SECRET_ACCESS_KEY:", env.S3_SECRET_ACCESS_KEY);
```

As quatro linhas imprimem credenciais completas em `stderr` a cada boot. Em Docker, isso vai para o log do container; em orquestradores, para o agregador de logs. `DATABASE_URL` normalmente carrega usuário e senha; `S3_SECRET_ACCESS_KEY` é o segredo do bucket. O prefixo `[DEBUG1]` indica código de depuração que sobrou.

Agravante: as linhas 29 e 33 são exatamente os valores que o `SensitiveDataFilter` (regra do `AGENTS.md`, seção 4) manda manter longe de qualquer saída externa.

### 3.3 Eventos realtime sem checagem de host (NEW-08) — CONFIRMED, Médio

`apps/api/src/realtime.ts:312` (`presentation:pointer`) e `:345` (`presentation:blackout`) fazem broadcast para a sala da sessão sem verificar `role`, ao contrário de `remote_key`/`navigate` (que checam host em `:677,720`). Combinado com 3.1, qualquer participante consegue mover o laser, alternar o blackout e desestabilizar o palco. Não há throttling nesses handlers, então também é um vetor de flood simples.

O comentário em `:308` ("Forward laser/spotlight pointer events to ALL clients") mostra que a intenção era permitir que o controle remoto (host) emitisse; a checagem de host foi esquecida.

### 3.4 Superfícies públicas sem autenticação (NEW-07) — CONFIRMED, Baixo/Médio

`apps/api/src/presentation-routes.ts`:

- `:149` `/api/presentations/:code/public` — estado público (esperado).
- `:153` `/public/deck` — deck público (por design; ver 4, R-05).
- `:260` `/api/presentations/:code/tela.jpg` — gera imagem do telão sem auth, com `Cache-Control: public` (`:270`).
- `:289` e `:295` `/metrics` e `/metrics.json` — métricas sem auth.
- `:310` `/metrics/reset` — protegido por host token e quota, mas ver 3.1.
- `:353` estado público.

Impacto: enumeração de sessões ativas e consumo de CPU/armazenamento por geração de imagem e leitura de métricas. Não vaza conteúdo sensível por si só, mas amplia a superfície para abuso e reconhecimento.

### 3.5 Importação de decks — SSRF, upload e CSP

**SSRF (PARTIALLY protect / CONFIRMED gape):** `apps/api/src/presentation-import-routes.ts:49-62` exige `https:` e bloqueia `localhost`, `.localhost`, `.local`, `.internal`, `127.`, `10.`, `172.16-31.`, `169.254.`, `192.168.`, `0.`, `::1`, `fe80:`. É uma lista de bloqueio razoável. Dois pontos ficam abertos:

- Bloqueio por prefixo de string é contornável com notação alternativa de IP (decimal, octal, IPv6 mapeado) e com DNS rebinding (o hostname resolve para IP interno depois da validação). A validação precisa ser sobre o IP resolvido, não sobre o hostname.
- `:431` libera explicitamente o host `docs.google.com` para export PDF; o `safeGoogleId` em `:437` é validado por regex, o que limita a injeção de path, mas o fetch ainda segue o host fixo — aceitável.

**Upload:** `:27` `maxBytes = 15MB` para o fetch remoto; `:656` `bodyLimit: 150 * 1024 * 1024` (150MB) no upload direto. O arquivo temporário é criado com `mode: 0o600` (`:304`), o que é correto. A assimetria 15MB vs 150MB merece confirmação: 150MB por requisição, sem quota aparente, é um vetor de exaustão de disco.

**CSP do deck servido (NEW-03) — CONFIRMED, Alto:** `:867`:

```
default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; ...; frame-ancestors *;
```

Um deck importado pode conter HTML/JS (Slidev, HTML em PPTX). Com `unsafe-eval` e `unsafe-inline` na mesma origem, qualquer script no conteúdo do deck executa. `frame-ancestors *` permite que qualquer site embuta a página — clickjacking. Como o palco e o controle remoto compartilham origem, a combinação é séria. O correto seria servir conteúdo de deck em origem isolada (subdomínio sem cookies), sem `unsafe-eval`, e `frame-ancestors 'self'`.

**Zip slip / path traversal:** não encontrei escrita de arquivo com nome controlado pelo cliente; o fluxo usa arquivo temporário com nome gerado e `0o600`. Sem achado confirmado.

### 3.6 CRM sem autorização (NEW-01) — CONFIRMED, Alto

`apps/api/src/crm-routes.ts` registra `GET/POST/DELETE` para `events`, `organizations`, `contacts`, `relationships`, `sponsorships`, `deliverables`, `activities`, incluindo `import-csv` (`:112`) e `export-csv` (`:118`). Nenhuma rota chama `requireAdmin` ou valida token. O escopo é só `getWs(req)` (`:22`), que lê `x-workspace-id` com default `"default"`.

Efeito prático: `GET /api/crm/contacts/export-csv` sem nenhum header devolve os contatos do workspace `default`; `POST /api/crm/contacts/import-csv` injeta dados. Isso é o vazamento de PII mais direto do código.

### 3.7 Quiz e Word Cloud (NEW-02) — CONFIRMED, Alto

`quiz-routes.ts`:

- `:323,339` — `adminToken && token === adminToken`, comparação `===`. Funciona, mas é timing-vulnerável e depende de `MEETSTACK_ADMIN_TOKEN` estar definido. Em `docker-compose.yml:102` o default é vazio (`${MEETSTACK_ADMIN_TOKEN:-}`), então em stack padrão `adminToken` é `undefined` e o caminho administrativo fica fechado por acidente — não por design. Se alguém define o token, ele vale para **todos** os workspaces.
- As demais rotas de gestão usam só `getWorkspaceId` (`:17-18`).

`word-cloud-routes.ts`: `:64-160` expõe `metrics`, `list`, `create`, `delete`, `duplicate`, `publish`, `archive`, `restore`, todos com `getWorkspaceId` (`:14-15`) e sem nenhuma checagem de admin. Não há token administrativo nesse módulo. Qualquer um apaga atividades de qualquer workspace trocando o header.

### 3.8 Web / StageView

**Cache offline e reconciliação:** `modules/live-presentations/src/presentation/StageView.tsx:439-441` carrega `getPublicDeck` e normaliza. A reconciliação (`:410-446`) atualiza `currentStepIndex`, `isBlackout`, `totalSlides` e mescla o slide atual. O comportamento é conservador — não reescreve o deck inteiro nem força slide remoto sobre a seleção local. **PARTIALLY_CONFIRMED** quanto a "reconciliação suave"; não há bug óbvio, mas o teste de offline real não foi executado nesta auditoria (só leitura de código).

**Vazamento de notas / payload público (R-05):** `modules/live-presentations/src/application/live-presentation-service.ts:384-394` remove `notes` de cada slide e filtra `links` para `released`. `snapshot` (host) mantém `speakerNotes`. **FALSE_POSITIVE** para a alegação de que notas vazam pelo endpoint público. O ponto residual é o índice de slides: `presentation-routes.ts:152` continua expondo a contagem/ordem, o que pode revelar tamanho do deck, mas não conteúdo.

**Confiança no cliente:** o StageView aceita o deck público e o exibe. Como o deck público é sanitizado no servidor, o risco de XSS via notas não existe. O risco de XSS via conteúdo do próprio deck (HTML importado) já está coberto por 3.5.

---

## 4. Escopo 2 — Verificação independente dos benchmarks

### R-01 — Autoridade por cabeçalho → **CONFIRMED** (Crítico)

Evidência em 3.1. O benchmark acertou em cheio. `feature-guard.ts:24-26`, `realtime.ts:45`, `crm-routes.ts:22`.

### R-02 — Credenciais no log → **CONFIRMED** (Alto)

Evidência em 3.2. Quatro segredos por boot.

### R-03 — Estado não persistido → **PARTIALLY_CONFIRMED** (Médio)

`docker-compose.yml:183-189` declara apenas `postgres_data`, `redis_data` e `rustfs_data`. Não há volume para artefatos de aplicação (uploads/temporários). Postgres/Redis/RustFS persistem; o que estiver fora deles (arquivos temporários de importação, cache em disco) se perde ao recriar o container. O benchmark está correto no essencial, mas o alcance é menor do que "todo o estado some".

### R-04, R-06, R-07, R-08, R-09 — **INCONCLUSIVE**

Esses itens dependem de decisão de produto, processo de release ou configuração de ambiente que o código não determina (ex.: política de backup, SLA, segregação de rede). Não há evidência de código que confirme nem refute. Ficam como riscos de processo, não de implementação.

### R-05 — Vazamento de notas → **FALSE_POSITIVE** (notas) / **PARTIALLY_CONFIRMED** (índice)

`publicDeck` remove `notes` e filtra links não liberados (`live-presentation-service.ts:391-392`). A alegação de que a plateia recebe notas é falsa neste commit. Permanece verdadeiro que o índice de slides é público (`presentation-routes.ts:152`).

### R-10 — Divergência de versões / manifesto → **CONFIRMED** (Baixo)

- `package.json:3` → `0.1.2`; `apps/api/package.json:3` → `0.1.0`; `apps/web/package.json:3` → `0.1.0`.
- `modules/crm/manifest.ts:11` → `status: "available"`; `packages/core/src/features/feature-registry.ts:61-62` → `lifecycleStatus: "BETA"`, `defaultAvailability: "DISABLED"`.
- Fallbacks `"0.1.0"` em UI: `InfrastructureStatus.tsx:141`, `SettingsAdminPanels.tsx:341,874`, `Sidebar.tsx:248,253`; `server.ts` health devolve `version: "0.1.0"` hardcoded.

Resultado: a UI pode mostrar `0.1.0` mesmo com o pacote em `0.1.2`, e o CRM aparece como "disponível" no manifesto mas "desabilitado" no registro de features.

### Top-8 do `RED_TEAM_REPORT.md`

Os oito modos de falha do relatório anterior se resumem a: (1) autoridade por header, (2) segredos em log, (3) CRM aberto, (4) realtime sem host check, (5) notas públicas, (6) ausência de persistência, (7) versões divergentes, (8) ausência de auth em quiz/word-cloud. Todos foram reavaliados acima. Itens (1), (2), (3), (4), (8) confirmados; (5) é falso positivo na parte de notas; (6) parcial; (7) confirmado.

---

## 5. Escopo 3 — Supply chain, CI/CD, Docker e Docs-vs-Code

### 5.1 Workflows (`.github/workflows/`)

Avaliação geral: **boa postura**. O que confirmei:

- `permissions: contents: read` como padrão nos workflows.
- Ações fixadas por SHA, não por tag móvel.
- `security-events: write` escopado apenas onde há upload de SARIF.
- `release.yml` exige `refs/heads/main`, impedindo release a partir de branch.
- Não há `pull_request_target` (o vetor clássico de injeção de código em PR de fork).

Pontos de atenção (não bloqueantes): `demo-showcase.yml` e workflows com `workflow_dispatch` precisam manter o mesmo `contents: read`; qualquer `pull_request` que monte scripts a partir do corpo do PR deve passar por `env` e não por interpolação direta. Não encontrei interpolação direta de `github.event.*` em `run:`, então o risco é baixo.

### 5.2 Dockerfiles

- `apps/api/Dockerfile`: runtime com `USER nodejs` (não-root) e `HEALTHCHECK`. **Bom.**
- `apps/web/Dockerfile`: builder `node:26-alpine`, runtime `nginx:alpine`, `EXPOSE 80`, **sem `USER`** → roda como root (NEW-06, Médio). O `HEALTHCHECK` usa `127.0.0.1:80`. Correção: usar `nginxinc/nginx-unprivileged` ou criar usuário e escutar em 8080.

### 5.3 docker-compose.yml

- `:102` `MEETSTACK_ADMIN_TOKEN: ${MEETSTACK_ADMIN_TOKEN:-}` — default vazio. Em stack padrão, o único controle administrativo real (quiz) fica sem valor.
- `:121` `CORS_ORIGIN: "${CORS_ORIGIN:-*}"` e `apps/api/src/env.ts:71` `CORS_ORIGIN: z.string().default("*")`. O servidor usa `origin: options.corsOrigin ?? true` (`server.ts:272`), então `*` reflete qualquer origem. Sem `credentials: true`, não há roubo de cookie, mas a política é permissiva demais para produção.
- `:108` `DATABASE_URL` embute `${POSTGRES_PASSWORD}` no default — funcional, mas acopla senha à URL e facilita vazamento por log (ver 3.2).
- Volumes: só `postgres_data`, `redis_data`, `rustfs_data` (R-03).

### 5.4 Docs vs código

- Versão: documentação e UI falam `0.1.0`/`0.1.2` de forma inconsistente (R-10).
- CRM: manifesto diz `available`, registro diz `BETA/DISABLED` (R-10). Uma ferramenta documentada como pronta está desligada por padrão.
- `apps/api/src/server.ts:267-268` desliga `contentSecurityPolicy` do `helmet` globalmente (NEW-04). A proteção de CSP existe só na rota de deck importado, e lá com `unsafe-*` (3.5). Ou seja, a API e o web não têm CSP efetiva.
- O endpoint `/health` (`server.ts` ~300) reporta `version: "0.1.0"` fixo, divergindo do pacote.

---

## 6. Novos riscos (não catalogados nos benchmarks)

| ID     | Risco                                                                     | Severidade  |
| ------ | ------------------------------------------------------------------------- | ----------- |
| NEW-01 | `/api/crm/*` sem autorização (PII exposta via export-csv)                 | Alto        |
| NEW-02 | Quiz/Word Cloud gerenciados só por `x-workspace-id`; word-cloud sem admin | Alto        |
| NEW-03 | CSP do deck com `unsafe-eval`/`unsafe-inline`/`frame-ancestors *`         | Alto        |
| NEW-04 | `helmet` com CSP desligada globalmente                                    | Médio       |
| NEW-05 | CORS default `*`                                                          | Médio       |
| NEW-06 | Imagem web roda como root                                                 | Médio       |
| NEW-07 | Métricas e `tela.jpg` públicos; upload de 150MB sem quota                 | Baixo/Médio |
| NEW-08 | Ponteiro/blackout realtime sem checagem de host e sem throttling          | Médio       |
| NEW-09 | Comparação de token administrativo com `===` (timing)                     | Baixo       |

---

## 7. Fora de escopo / sugestões

- **Backup e retenção** de `postgres_data`/`rustfs_data` não são cobertos por código; precisam de política operacional (R-04/R-06).
- **Teste de offline real** do StageView (cortar rede, navegar, religar) não foi executado — a auditoria foi estática.
- **Rate limiting global** na API não foi observado; há quota pontual em `metrics/reset`. Recomenda-se um limitador por IP/rota.
- **Rotação de segredos** e uso de `SensitiveDataFilter` em logs de aplicação (não só em prompts de IA) merecem verificação à parte.

---

## 8. Recomendações priorizadas

1. **Substituir autoridade por header por sessão assinada** (Crítico). Sem isso, os demais controles são teatro.
2. **Remover as linhas `[DEBUG1]` do `index.ts`** e adicionar um filtro de redação no logger (Alto).
3. **Fechar `/api/crm/*` e a gestão de quiz/word-cloud** atrás do mesmo controle de sessão/admin, com comparação de token em tempo constante (Alto).
4. **Isolar a origem do deck importado**: subdomínio sem cookies, remover `unsafe-eval`, `frame-ancestors 'self'` (Alto).
5. **Reativar CSP no `helmet`** com política mínima e restringir CORS a origens conhecidas (Médio).
6. **Rodar o nginx como não-root** e adicionar volume para artefatos de aplicação (Médio).
7. **Versionar de forma única** (ler do `package.json`) e alinhar manifesto do CRM ao registro de features (Baixo).

---

## Anexo — Evidências principais

```
apps/api/src/feature-guard.ts:24-26   x-workspace-id/x-user-id/x-user-role com defaults
apps/api/src/realtime.ts:45           role do socket = x-user-role ?? "user"
apps/api/src/realtime.ts:312,345      pointer/blackout broadcast sem host check
apps/api/src/realtime.ts:677,720      remote_key/navigate host-gated
apps/api/src/index.ts:27-33           log de DATABASE_URL/REDIS_URL/S3_*
apps/api/src/crm-routes.ts:22         getWs(req) apenas; sem requireAdmin
apps/api/src/quiz-routes.ts:323,339   token === adminToken
apps/api/src/word-cloud-routes.ts:14  getWorkspaceId sem admin
apps/api/src/presentation-routes.ts:149,153,260,289,295,310,353  rotas públicas
apps/api/src/presentation-import-routes.ts:49-62  SSRF blocklist por prefixo
apps/api/src/presentation-import-routes.ts:656    bodyLimit 150MB
apps/api/src/presentation-import-routes.ts:867    CSP unsafe-eval/frame-ancestors *
apps/api/src/server.ts:267-268        helmet contentSecurityPolicy: false
apps/api/src/server.ts:272            cors origin ?? true
apps/api/src/env.ts:71                CORS_ORIGIN default "*"
apps/web/Dockerfile:38                EXPOSE 80; sem USER
docker-compose.yml:102,121,183-189    admin token vazio, CORS *, volumes
package.json:3 / apps/*/package.json:3  0.1.2 vs 0.1.0
modules/crm/manifest.ts:11            status "available"
packages/core/src/features/feature-registry.ts:61-62  BETA/DISABLED
modules/live-presentations/src/application/live-presentation-service.ts:384-394 publicDeck sem notes
```

Fim do relatório.
