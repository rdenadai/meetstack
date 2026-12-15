# Test Strategy — MeetStack v0.2.x

**Princípio:** Quantidade de testes não substitui cobertura de cenários críticos. Todos os testes devem rodar sem exigir infraestrutura externa obrigatória (fallback in-memory), complementados por suítes reais com PostgreSQL, Redis, RustFS, HTTP e Socket.IO.

---

## 1. Pirâmide de Validação por Fase

| Camada                       | Ferramenta                                                                             | Escopo Obrigatório                                                                                                                                                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Estática**                 | `pnpm typecheck`, `pnpm lint`, `pnpm format:check` (arquivos rastreados), `pnpm audit` | Zero erros TS estrito, zero violações ESLint, zero vulnerabilidades high/critical (e resolver moderate `esbuild`)                                                                                                                     |
| **Unitário**                 | Vitest (`pnpm test`, `make orchestration-test`)                                        | Argon2id hashing/verify, CSRF token, RBAC `AuthorizationService` (anti-escalação, último admin, roles customizadas), DNS SSRF guard, ZIP slip/bomb guard, redação de logs                                                             |
| **Integração API & DB**      | Vitest + Fastify + PostgreSQL (Drizzle)                                                | Bootstrap concorrente (`409`), login/logout/expiração/revogação, reset SMTP e admin, matriz positiva/negativa das 5 roles + anônimo + conta desativada, isolamento de workspace/recurso, persistência e crash recovery                |
| **Integração Realtime**      | Vitest + `socket.io-client` real                                                       | Rejeição de `blackout`/`pointer`/`poll_toggle` por `audience`, isolamento de rooms `:host` vs público, desconexão/revalidação após revogação de sessão ou troca de permissão                                                          |
| **E2E UI/UX & A11y**         | Playwright (Chromium)                                                                  | Bootstrap `/setup`, login/logout, Sidebar expandida/recolhida/mobile, gestão de usuários e roles, upload de avatar, Dark/Light, PT-BR/EN, navegação por teclado, **participação pública via QR Code sem redirecionamento para login** |
| **Carga & Resiliência (1E)** | k6 / Node `socket.io-client` real                                                      | Patamares progressivos: **30, 100, 250 e 500 conexões simultâneas** + **1.000 conexões (stress)** com HTTP real, Socket.IO real, rajadas de reações/respostas, queda e reconexão em massa, restart de dependências                    |

---

## 2. Matriz Obrigatória de Testes Negativos (Homologação 1F)

1. Acesso anônimo a rotas administrativas/gestão → `401 Unauthorized` (nunca `200`).
2. Headers forjados (`x-user-role: admin`, `x-user-role: internal_tester`, `x-internal-tester: true`, `x-workspace-id: outro`) → ignorados (`401`/`403`).
3. Login inválido / brute force → `401` genérico + `429 Too Many Requests`.
4. Conta desativada (`status: disabled`) → login bloqueado e sessões anteriores invalidadas imediatamente.
5. Sessão expirada ou revogada → rejeitada em HTTP e Socket.IO.
6. Reset de senha → resposta anti-enumeração, token expirado/reutilizado rejeitado, sessões antigas revogadas.
7. Escalação de privilégio → `ORGANIZER`/`MODERATOR`/`VIEWER` bloqueados ao tentar gerenciar usuários/roles ou conceder permissões superiores; remoção do último `ADMIN` bloqueada.
8. Participação pública via QR Code → `200` sem login para `/session/:code`, `/quiz/join/:code`, `/interactions/wc/:code`, `/racer/join/:code`, `/raffle/:code`, porém **zero** exposição de `speakerNotes`, slides futuros ou controle de palco.
