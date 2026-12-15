# ADR — Estratégia de Autenticação (MeetStack v0.2.x)

**Status:** Proposto (Fase 1A — pronto para implementação na Fase `1B.2` após aprovação)  
**Contexto:** MeetStack é uma plataforma open-source, local-first e self-hosted com dashboard administrativo/organizador, controle remoto de palco e participação pública via QR Code. Precisa de autenticação real, revogável, resistente a XSS/CSRF e simples de operar sem IdP externo obrigatório.

---

## Decisão

Adotar **Sessões Opacas Server-Side em PostgreSQL** entregues via **Cookie `HttpOnly` + `SameSite=Lax`**, combinadas com **Proteção CSRF (Synchronizer Token / Double-Submit vinculado à sessão)** e **Argon2id** para hashing de senhas.

### Detalhamento Técnico

1. **Sessões Opacas vs JWT em `localStorage`:**
   - **Escolhido:** Token aleatório CSPRNG (`32 bytes` → base64url), armazenado no PostgreSQL como `SHA-256(token)` na tabela `auth_sessions`.
   - **Rejeitado:** JWT de longa duração em `localStorage` (exposto a XSS, difícil de revogar imediatamente em desativação de conta, alteração de roles ou reset de senha).
   - **Benefício:** Revogação instantânea (`revoked_at = NOW()`) em logout, troca de senha, desativação de conta, encerramento remoto de sessões ativas e alteração de permissões.
2. **Cookies Seguros:**
   - Nome: `meetstack_session` (prefixo `__Host-meetstack_session` quando em HTTPS estrito).
   - Flags: `HttpOnly: true`, `Path: /`, `SameSite: Lax` (permite navegação direta para o dashboard sem quebrar UX, bloqueando POST cross-site), `Secure: true` sempre que `PUBLIC_URL` ou a requisição for HTTPS (`x-forwarded-proto=https`).
   - Expiração: deslizante configurável (padrão 24h de inatividade / 7 dias máximo absoluto), com rotação do ID de sessão no login e troca de senha (prevenção de Session Fixation).
3. **Proteção CSRF:**
   - Obrigatória em todos os métodos mutáveis (`POST`, `PUT`, `PATCH`, `DELETE`) autenticados por cookie.
   - Mecanismo: validação de header `X-CSRF-Token` contra o `csrf_secret` da sessão (ou token derivado HMAC) + verificação de `Origin`/`Referer` contra a allowlist CORS.
4. **Hashing de Senhas:**
   - **Argon2id** (parâmetros recomendados OWASP: `memoryCost >= 19456 KiB` / 19 MiB, `timeCost >= 2`, `parallelism = 1`). Fallback justificado apenas se build nativo falhar em alguma plataforma: `node:crypto.scrypt` com `N=32768, r=8, p=1` (documentado, preferência estrita por Argon2id).
   - Política mínima de senha: `>= 12 caracteres`, sem truncamento silencioso abaixo de 64 bytes, verificação de senhas vazadas/triviais básica e rate limiting no endpoint de login (por IP e por e-mail normalizado).
5. **Localhost / LAN HTTP vs Exposição Pública HTTPS:**
   - **Localhost / LAN (HTTP):** Cookies funcionam sem `Secure` apenas quando a origem é `localhost`/`127.0.0.1` ou `LAN_URL` HTTP explícita, exibindo aviso visual discreto no painel admin informando que credenciais trafegam em HTTP local e não devem ser expostas na internet.
   - **Exposição Pública (`PUBLIC_URL` / Cloudflare Tunnel):** HTTPS obrigatório para login e rotas autenticadas; cookies emitidos com `Secure: true` e header `Strict-Transport-Security` (HSTS).
6. **Compatibilidade com `hostToken`:**
   - Apresentações e interações continuam suportando `hostToken` escopado por sessão para abrir o controle remoto no celular sem precisar digitar senha no palco, porém com escopo restrito àquela sessão, expiração ao encerrar a sessão, revogação/rotação pelo organizador e **nunca** embutido em QR Codes públicos da plateia.

---

## Consequências

- **Positivas:** Revogação em tempo real, resistência a roubo de token via XSS, zero dependência de provedor externo, compatível com self-hosting e fallback in-memory para testes.
- **Trade-offs:** Cada requisição autenticada consulta `auth_sessions` (1 lookup por PK/índice único em PostgreSQL ou cache Redis de curtíssimo TTL com pub/sub de invalidação), custo desprezível (< 1ms) para o perfil de tráfego administrativo do MeetStack.
