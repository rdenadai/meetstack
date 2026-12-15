# Security Assessment — MeetStack v0.2.x (Fase 1A)

**Commit Auditado:** `d5a9c505238ffadd5ac907e0ac35657b4b540f9e`  
**Padrões Consultados:** OWASP Top 10:2021, OWASP API Security Top 10:2023, OWASP ASVS 4.0.3, CIS Docker Benchmark v1.6  
**Escopo:** Auditoria estática read-only multiagente (Antigravity + Bit-OpenCode + Rover-Claude) + checks automatizados (`pnpm audit`, secret scan, Docker config).

---

## 1. Avaliação por Domínio OWASP

| Domínio                                              | Postura Atual    | Principais Achados                                                                                                                                                                                                                                                                               |
| ---------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Broken Access Control / IDOR / BOLA**              | **CRÍTICA**      | `F-002`, `F-003`, `F-004`, `F-005` — Autoridade derivada de headers `x-user-role`/`x-workspace-id`/`x-internal-tester`; rotas CRUD de CRM, Quiz e Word Cloud sem autenticação; `pointer`/`blackout`/`poll_toggle` sem checagem real de host.                                                     |
| **Authentication & Session Management**              | **INSUFICIENTE** | Apenas `MEETSTACK_ADMIN_TOKEN` estático (vazio por padrão no `docker-compose.yml`) e `hostToken` por apresentação. Não há usuários, sessões revogáveis, login, logout ou recuperação de senha.                                                                                                   |
| **Secret Management & Logging**                      | **CRÍTICA**      | `F-001` — `apps/api/src/index.ts:27-33` imprime `DATABASE_URL`, `REDIS_URL`, `S3_ACCESS_KEY_ID` e `S3_SECRET_ACCESS_KEY` em stderr no startup. Tracked files passaram no secret scan (zero chaves hardcoded no git).                                                                             |
| **Injection & XSS & Clickjacking**                   | **ALTA**         | Drizzle ORM parametriza SQL (bom); porém `presentation-import-routes.ts:867` serve decks importados com CSP `unsafe-eval`, `unsafe-inline` e `frame-ancestors *` na mesma origem (`F-006`). `helmet` desativa CSP globalmente (`F-013`).                                                         |
| **CSRF & CORS**                                      | **MÉDIA**        | `CORS_ORIGIN` default `*` (`F-014`). Proteção CSRF ainda inexistente — será **obrigatória** assim que cookies de sessão entrarem em `1B.2`.                                                                                                                                                      |
| **SSRF & File Upload & ZIP Slip**                    | **ALTA**         | `F-009` (blocklist SSRF por prefixo de hostname, vulnerável a DNS rebinding / IPs alternativos); `F-010` (upload 150 MB sem quota nem limites de descompressão/zip bomb). Escrita temporária usa `mode: 0o600` (positivo).                                                                       |
| **WebSocket Security & Room Isolation**              | **CRÍTICA**      | `F-003` — Namespace isolation existe (`/presentations`, `/quiz`, `/wordcloud`, `/`), mas `pointer`, `blackout` e `poll_toggle` falham na autorização do emissor e não têm throttling.                                                                                                            |
| **Rate Limiting & DoS**                              | **MÉDIA**        | `F-018` — Sem rate limiting global na API; `tela.jpg` e `/metrics` abertos (`F-016`).                                                                                                                                                                                                            |
| **Supply Chain & CI/CD**                             | **BOA**          | `.github/workflows/*.yml` usa `permissions: contents: read`, actions fixadas por SHA, sem `pull_request_target`, `release.yml` restrito a `main`. `pnpm audit`: 1 vulnerabilidade `moderate` (`esbuild <=0.24.2` em `devDependencies` via `drizzle-kit`, `F-017`).                               |
| **Docker & Infrastructure Security**                 | **MÉDIA**        | `apps/api/Dockerfile` usa `USER nodejs` (bom); `apps/web/Dockerfile` roda Nginx como `root` (`F-015`). `/health` retorna `200` em `degraded` (`F-012`). Volumes existem para Postgres/Redis/RustFS, mas não para `/tmp/meetstack-data` (`F-008`).                                                |
| **Superfícies Públicas (LAN / Tunnel / PUBLIC_URL)** | **ALTA**         | Quick Tunnel (`*.trycloudflare.com`) e `PUBLIC_URL` expõem diretamente a API/Web à internet pública. Sem `1B.1`–`1B.3`, qualquer participante com o link do QR Code alcança endpoints de gestão (`/api/quizzes`, `/api/wordcloud`, `/api/crm`, `/metrics`) e pode sabotar o palco via Socket.IO. |

---

## 2. Controles Existentes Validados (A Preservar)

- **CSPRNG:** `node:crypto.randomInt` e `randomBytes` em sorteios e geração de códigos/tokens.
- **Transações de Sorteio:** `PostgresRaffleRepository` com `SELECT ... FOR UPDATE`.
- **Admin Auth Helper:** `apps/api/src/admin-auth.ts` usa `timingSafeEqual` e nega por padrão quando o token não está configurado.
- **Isolamento de Speaker Notes:** `publicDeck` remove `notes` e filtra `links` para `released` (`F-024` confirmado como falso positivo).
- **CI/CD Hardening:** Actions pinadas por SHA e permissões mínimas em `.github/workflows/`.

---

## 3. Veredito de Segurança da Baseline `v0.1.2`

O MeetStack `v0.1.2` **NÃO está apto para exposição pública ou eventos ao vivo não confiáveis** até a conclusão de `1B.1` (Security Hardening), `1B.2` (Identity & Auth) e `1B.3` (RBAC).
