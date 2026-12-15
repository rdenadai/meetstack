# Remediation Plan — MeetStack v0.2.x

**Regra de Governança:** Não criar autenticação temporária descartável; onde uma correção depender da camada definitiva de IAM (`1B.2`) ou RBAC (`1B.3`), a dependência fica explícita e o finding permanece aberto até a homologação da fase correspondente.

---

## Sequenciamento por Fase

### Fase 1B.1 — Security Hardening (Remediações Imediatas sem Auth Temporária)

| Finding           | Ação Concreta                                                                                                                                                                                                                                 | Dependência                              | Validação / Regressão                                                                     |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------- |
| `F-001`           | Remover `console.error("[DEBUG1]...")` em `apps/api/src/index.ts:27-33`; adicionar redação de secrets no logger Pino/Fastify                                                                                                                  | Nenhuma                                  | Teste unitário verificando ausência de URLs com senha e chaves S3 no boot                 |
| `F-003`           | Exigir `hostToken` verificado no handshake/handler para `presentation:pointer`, `POINTER`, `presentation:blackout` e remover bypass `role === "stage"` em `presentation:poll_toggle` (`realtime.ts:309-363`); adicionar throttling por socket | Integração final RBAC em `1B.3`          | Teste Socket.IO: cliente `audience` recebe rejeição em `blackout`/`pointer`/`poll_toggle` |
| `F-006`           | Isolar renderização de decks importados (sandbox sem cookies / origem isolada), remover `unsafe-eval` e restringir `frame-ancestors 'self'` (`presentation-import-routes.ts:867`)                                                             | Nenhuma                                  | Teste verificando headers CSP e ausência de `frame-ancestors *`                           |
| `F-007`           | Separar endpoint de Stage (autorizado para cache offline) do endpoint público `GET /api/presentations/:code/deck` (filtrando `slides.slice(0, currentSlideIndex + 1)`)                                                                        | Autorização final de Stage em `1B.3`     | Teste garantindo que plateia nunca recebe `slideIndex > currentSlideIndex`                |
| `F-009`           | Substituir blocklist SSRF por prefixo (`presentation-import-routes.ts:49-62`) por resolução DNS (`dns.lookup({ all: true })`) + bloqueio CIDR IPv4/IPv6 privados e validação de redirects                                                     | Nenhuma                                  | Testes unitários com `127.0.0.1`, `::ffff:127.0.0.1`, `169.254.169.254`, IP decimal/octal |
| `F-010`           | Aplicar quota/rate-limit no upload de apresentações, limite de entradas ZIP, limite de tamanho descomprimido (anti zip-bomb) e checagem canônica de path (anti Zip Slip)                                                                      | Nenhuma                                  | Testes com arquivo ZIP malicioso (traversal e alta razão de compressão)                   |
| `F-011`           | Trocar `token === adminToken` em `quiz-routes.ts:323,339` por `requireAdmin` / `timingSafeEqual`                                                                                                                                              | Substituição definitiva em `1B.2`/`1B.3` | Teste unitário + inspeção estática                                                        |
| `F-012`           | Atualizar `/health` (`server.ts:277-310`) para retornar HTTP `503` quando `status === "degraded"`, e expor `/health/live` vs `/health/ready`                                                                                                  | Nenhuma                                  | Teste de integração simulando DB/Redis indisponível → `503`                               |
| `F-013`           | Reativar CSP restritiva no `helmet` (`server.ts:267-268`) e headers de segurança no Nginx                                                                                                                                                     | Nenhuma                                  | Teste verificando headers `Content-Security-Policy` e `X-Frame-Options`                   |
| `F-014`           | Substituir `CORS_ORIGIN=*` por allowlist explícita (`PUBLIC_URL`, `LAN_URL`, `CORS_ORIGIN`)                                                                                                                                                   | Compatível com cookies `1B.2`            | Teste rejeitando origem não autorizada                                                    |
| `F-015`           | Migrar `apps/web/Dockerfile` para `nginxinc/nginx-unprivileged:alpine` (porta `8080`, non-root)                                                                                                                                               | Nenhuma                                  | `docker inspect` confirmando `User != root` e container `healthy`                         |
| `F-016`           | Proteger `/metrics` e `/metrics.json` atrás de `requireAdmin` (depois RBAC); aplicar rate limit em `tela.jpg`                                                                                                                                 | `1B.3` para RBAC                         | Teste retornando `401` em `/metrics` sem auth                                             |
| `F-017`           | Atualizar `drizzle-kit` / override seguro para eliminar `esbuild <=0.24.2`                                                                                                                                                                    | Nenhuma                                  | `pnpm audit --audit-level=moderate` com 0 vulnerabilidades                                |
| `F-018`           | Registrar rate limiting global na API Fastify (`@fastify/rate-limit` com fallback in-memory / Redis)                                                                                                                                          | Nenhuma                                  | Teste 429 ao exceder limite                                                               |
| `F-002` (parcial) | Desativar imediatamente elevação `x-internal-tester` e `x-user-role: internal_tester` em produção (`feature-guard.ts:34-38`)                                                                                                                  | Remoção completa em `1B.3`               | Teste negativo em `NODE_ENV=production`                                                   |

### Fase 1B.2 — Identity & Authentication

- Fechamento de `F-011` (eliminação de dependência de `MEETSTACK_ADMIN_TOKEN` estático), implementação de `users`, `auth_sessions`, `password_reset_tokens`, `iam_audit_logs`, Argon2id, cookies `HttpOnly`/`SameSite`, CSRF, bootstrap seguro e recuperação de senha.

### Fase 1B.3 — RBAC & Permissions

- Fechamento definitivo de `F-002`, `F-003`, `F-004`, `F-005`, `F-007` (Stage auth) e `F-016`: zero confiança em `x-user-role`/`x-workspace-id`, autorização centralizada em todas as 226 rotas HTTP e eventos Socket.IO privilegiados, roles customizadas e proteção do último admin.

### Fase 1C — Persistence & Data Integrity

- Fechamento definitivo de `F-008` e `F-023`: migração dos 7 arquivos `/tmp/meetstack-data/*.json` + sessões Word Cloud para PostgreSQL/Redis + estratégia de backup/restore validada.

### Fase 1D & 1E — Functional Fixes, Reliability & Performance

- Fechamento de `F-019`, `F-020`, `F-021`, `F-022` (reconciliação offline `StageView`), `F-025` (carga real 30→500 e stress 1000 conexões + fallback WebGL→Canvas 2D).
