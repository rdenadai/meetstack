# Independent Audit — Fase 1B.1: Security Hardening (MeetStack v0.2.x)

**Data:** 2026-12-11  
**Auditor Independente:** Bit-OpenCode (`a5@wal-desktop`, política `FREE_ONLY`, modelo `Muse Ember 1.1 Free Default / OpenCode`, custo `$0.00`)  
**Modo de Acesso:** Estritamente `READ-ONLY` (verificado: nenhum arquivo modificado pelo auditor)  
**Escopo Auditado:** Diff completo da Fase 1B.1 + novos módulos `ssrf-guard.ts`, `zip-guard.ts` e `phase1b1-security-hardening.test.ts`

---

## 1. Parecer Independente Inicial e Resposta do Orquestrador

A auditoria independente identificou **1 bug bloqueante** e **2 pontos de melhoria** que foram tratados antes da homologação final:

| Achado da Auditoria Independente                                                                                                                                                                                                                                      | Severidade     | Ação Tomada Antes do Encerramento                                                                                                                                                                                                                                                                                                                                                                         | Status                   |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| **F-014 (Socket.IO CORS multi-origem):** `attachRealtime` em `apps/api/src/realtime.ts:78` comparava `origin === corsOrigin` contra a string inteira separada por vírgulas, rejeitando qualquer `Origin` de navegador quando `CORS_ORIGIN` listava múltiplas origens. | **BLOQUEANTE** | **CORRIGIDO:** `attachRealtime` passou a usar a função unificada `isCorsOriginAllowed` (com allowlist parseada + `PUBLIC_URL`/`LAN_URL`/`TUNNEL_URL` + Quick Tunnel). Adicionado teste de regressão real em `phase1b1-security-hardening.test.ts` validando handshake Socket.IO com `Origin` autorizado (`http://localhost:5173`) e bloqueando `Origin` não autorizado (`https://evil.attacker.example`). | **RESOLVED**             |
| **F-006 (Check `startsWith` case-sensitive em `StageView.tsx`):** URL com caixa diferente (`HTTPS://...`) poderia contornar `!url.startsWith(origin)`.                                                                                                                | **MÉDIO**      | **CORRIGIDO:** Substituído por parse com `new URL(url, currentOrigin)` e comparação normalizada `targetUrl.origin.toLowerCase() !== currentOrigin.toLowerCase()`.                                                                                                                                                                                                                                         | **RESOLVED**             |
| **Regressão de UX no atalho de enquete no palco (`StageView.tsx`):** ao fechar `role === "stage"` em `presentation:poll_toggle`, o palco sem `hostToken` não pode mais alternar enquete localmente.                                                                   | **RESSALVA**   | **DOCUMENTADO:** Comportamento intencional de segurança até `1B.3` (RBAC de palco); o controle remoto autenticado (`RemoteControlView` com `hostToken`) mantém controle integral de enquetes, pointer e blackout.                                                                                                                                                                                         | **ACCEPTED RESERVATION** |

---

## 2. Checklist Consolidado por Finding (Pós-Correções da Auditoria)

| Finding | Avaliação Independente              | Observações / Dependências Futuras                                                                                                                                                                                                    |
| ------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `F-001` | **CLOSED**                          | Sem `[DEBUG1]` nem segredos em stdout/stderr; Pino `redact` configurado.                                                                                                                                                              |
| `F-002` | **PARTIAL**                         | `x-internal-tester` bloqueado sempre e headers de cliente ignorados em `NODE_ENV=production`. Remoção definitiva de dev headers e `checkSocketFeature` prevista para `1B.2`/`1B.3`.                                                   |
| `F-003` | **CLOSED (1B.1)**                   | Validação real de `hostToken` + throttling por socket em `pointer`/`blackout`/`poll_toggle`; integração RBAC em `1B.3`.                                                                                                               |
| `F-006` | **CLOSED**                          | CSP sem `unsafe-eval`/`frame-ancestors *`, `sandbox="allow-scripts"` sem `allow-same-origin` em `SlidevRenderer`, e check normalizado de `URL.origin` em `StageView`.                                                                 |
| `F-007` | **CLOSED (1B.1)**                   | Plateia recebe apenas `slides.slice(0, currentSlideIndex + 1)` sem `notes`; `stageDeck` autenticado via `hostToken` preserva cache offline do palco.                                                                                  |
| `F-009` | **CLOSED (com ressalva menor)**     | `dns.lookup({ all: true })` + validação IPv4/IPv6/CGNAT/ULA/IPv4-mapped + redirects manuais. Ressalva residual conhecida: ausência de IP pinning no socket HTTP (TOCTOU teórico em DNS rebinding de TTL 0s).                          |
| `F-010` | **CLOSED (com ressalva menor)**     | Inspeção pré-extração do EOCD/CD + limites de entradas/tamanho/razão + pós-checagem de symlinks/traversal + quota. Ressalva residual: dependência do binário `unzip` do sistema (substituível por extrator puro JS em fases futuras). |
| `F-011` | **PARTIAL (1B.1)**                  | `timingSafeEqual` seguro com checagem de comprimento unificado via `isValidAdminToken`. Remoção de `MEETSTACK_ADMIN_TOKEN` estático em `1B.2`.                                                                                        |
| `F-012` | **CLOSED**                          | `/health` e `/health/ready` retornam `503` em `degraded`; `/health/live` retorna `200` (usado no compose sem restart loops).                                                                                                          |
| `F-013` | **CLOSED**                          | `helmet` CSP + `X-Frame-Options` + `nosniff` na API e `CSP` + `Permissions-Policy` no Nginx.                                                                                                                                          |
| `F-014` | **CLOSED**                          | Allowlist multi-origem unificada entre `@fastify/cors` e Socket.IO `allowRequest`, coberta por teste real de handshake.                                                                                                               |
| `F-015` | **CLOSED**                          | `nginxinc/nginx-unprivileged:alpine` (`uid=101(nginx)`), porta `8080`, `docker-compose.yml` (`web` + `tunnel`) coerentes e validados em runtime.                                                                                      |
| `F-016` | **CLOSED (1B.1)**                   | `/metrics` e `/metrics.json` protegidos (`401` sem auth); `tela.jpg` com quota e `Cache-Control: private, max-age=2`.                                                                                                                 |
| `F-017` | **CLOSED**                          | `esbuild >=0.25.0 <1.0.0` via override; `pnpm audit --audit-level=moderate` com 0 vulnerabilidades.                                                                                                                                   |
| `F-018` | **CLOSED (com ressalva NAT/proxy)** | Rate limit global ativo (1200 req/min) e HTTP `429` preservado. Ressalva: configurar `trustProxy` quando atrás de reverse proxy em `1B.2`/produção.                                                                                   |
| `F-021` | **CLOSED (portas E2E)**             | Portas E2E isoladas (`3101`/`5174`) validadas sem conflito com `3001`. (`format:check` em arquivos não-rastreados permanece para `1D`.)                                                                                               |

---

## 3. Verificação de Governança e Escopo

- Nenhuma antecipação das fases `1B.2`, `1B.3`, `1B.4` ou `1C`.
- Nenhuma autenticação temporária descartável criada.
- `AGENTS.md` e alterações pré-existentes preservados; nenhum comando destrutivo (`git reset`/`git clean`) executado.
- **Parecer Independente Final (pós-correção dos 2 apontamentos):** **GO WITH RESERVATIONS** (ressalvas documentadas e alinhadas às dependências das Fases `1B.2`, `1B.3` e `1D`).
