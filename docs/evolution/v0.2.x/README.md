# MeetStack v0.2.x — Foundation, Security, Identity & Stability Program

**Programa:** Evolução `v0.2.x` (Fundação, Segurança, Identidade, RBAC, Persistência, Estabilidade e Homologação)  
**Baseline:** branch `main` · commit `d5a9c505238ffadd5ac907e0ac35657b4b540f9e` · `package.json` raiz `0.1.2` (UI/subpacotes `0.1.0`)  
**Fase Atual:** **Fase 1A — Discovery, Baseline & Security Audit** (somente leitura no código-fonte; implementação bloqueada até aprovação expressa do mantenedor)  
**Orquestrador:** Antigravity (`a1@wal-desktop`) via **Facade Code**  
**Data:** 2026-12-11

---

## Escopo do Programa v0.2.x

Consolidar a fundação compartilhada de segurança, identidade (IAM), autorização (RBAC), persistência durável, correções funcionais e confiabilidade sob carga real do MeetStack — mantendo os princípios **open source, local-first, self-hosted, modular e Clean Architecture**.

> **Fora de escopo:** Nenhum novo módulo de CRM, ERP, Event Management ou Live Engagement será implementado nesta iniciativa.

---

## Mapa de Artefatos (`docs/evolution/v0.2.x/`)

### Governança, Execução e Gates

- [MASTER_PLAN.md](MASTER_PLAN.md) — Plano mestre das fases `1A` a `1F`, dependências, critérios de aceite e integração da área de perfil na Sidebar.
- [EXECUTION_STATE.json](EXECUTION_STATE.json) — Checkpoint persistente para retomada entre Antigravity, Codex, Claude Code e OpenCode.
- [AGENT_EXECUTION_REPORT.md](AGENT_EXECUTION_REPORT.md) — Relatório factual dos agentes executados via Facade Code, redistribuição por limite de capacidade e evidências.
- [AGENT_HANDOFF.md](AGENT_HANDOFF.md) — Protocolo de passagem de bastão para a Fase `1B.1` (após autorização do mantenedor).
- [QUALITY_GATES.md](QUALITY_GATES.md) — Matriz dos 30 Quality Gates globais (`QG-01` a `QG-30`).
- [FINAL_VALIDATION.md](FINAL_VALIDATION.md) — Homologação e parecer independente da Fase 1A (classificação final).

### Segurança, Riscos e Remediação

- [FINDINGS_REGISTER.md](FINDINGS_REGISTER.md) — Registro consolidado de achados validados (`CONFIRMED`, `PARTIALLY_CONFIRMED`, `FALSE_POSITIVE`, `NOT_TESTED`) com `arquivo:linha` no commit `d5a9c50`.
- [SECURITY_ASSESSMENT.md](SECURITY_ASSESSMENT.md) — Auditoria ampliada OWASP Top 10:2021 / API Top 10:2023, CI/CD, Docker, uploads/importação, superfícies públicas (LAN/Tunnel/`PUBLIC_URL`).
- [THREAT_MODEL.md](THREAT_MODEL.md) — Modelagem de ameaças STRIDE por superfície (Dashboard, Host Remote, Stage, Audience QR, LAN, Cloudflare Tunnel, Imports, Realtime).
- [REMEDIATION_PLAN.md](REMEDIATION_PLAN.md) — Plano sequenciado de correção por fase (`1B.1` → `1F`) respeitando dependências arquiteturais.

### Identidade, Autenticação e Autorização (IAM / RBAC)

- [IDENTITY_ARCHITECTURE.md](IDENTITY_ARCHITECTURE.md) — Arquitetura compartilhada de IAM no `@meetstack/core` + `@meetstack/contracts`, bootstrap seguro, recuperação de senha (SMTP opcional + CLI local) e plano de integração na Sidebar.
- [AUTHENTICATION_ADR.md](AUTHENTICATION_ADR.md) — ADR de autenticação (sessões opacas revogáveis em PostgreSQL, cookies `HttpOnly`/`SameSite`, proteção CSRF, Argon2id, política LAN HTTP vs Public HTTPS).
- [AUTHORIZATION_ADR.md](AUTHORIZATION_ADR.md) — ADR de autorização centralizada (RBAC + escopo/recurso/ownership, zero confiança em headers `x-user-*`, compatibilidade de `hostToken`).
- [RBAC_MATRIX.md](RBAC_MATRIX.md) — Matriz de roles iniciais (`ADMIN`, `ORGANIZER`, `HOST`, `MODERATOR`, `VIEWER`), sessão limitada de participante público, catálogo `recurso.ação` e roles personalizadas.
- [PUBLIC_PRIVATE_ROUTE_MATRIX.md](PUBLIC_PRIVATE_ROUTE_MATRIX.md) — Inventário completo de **226 endpoints HTTP** e **todos os eventos Socket.IO** classificados por superfície, autenticação atual e permissão alvo.

### Persistência, Testes e Release

- [DATA_MIGRATION_PLAN.md](DATA_MIGRATION_PLAN.md) — Auditoria de persistência (`PostgreSQL`, `Redis`, `RustFS/S3`, `/tmp/meetstack-data/*.json`, memória) e estratégia segura de migração `v0.1.2 → v0.2.x`.
- [TEST_STRATEGY.md](TEST_STRATEGY.md) — Estratégia de validação (unitário, integração, E2E, matriz positiva/negativa RBAC, carga real HTTP + Socket.IO 30→1000 conexões).
- [RELEASE_PLAN.md](RELEASE_PLAN.md) — Estratégia de versionamento da série `v0.2.x`, compatibilidade de upgrade e critérios de publicação.

### Saídas Brutas de Agentes (`agent-outputs/`)

- [opencode_redteam_supplychain_audit.md](agent-outputs/opencode_redteam_supplychain_audit.md) — Auditoria Red Team, Supply Chain, CI/CD e Docker (Bit-OpenCode, `FREE_ONLY`).
- [opencode_routes_persistence_audit.md](agent-outputs/opencode_routes_persistence_audit.md) — Inventário completo de 226 rotas HTTP, 4 namespaces Socket.IO (19 C→S / 58 S→C) e auditoria de persistência (30 tabelas PG, migrations `0000–0008`) (Bit-OpenCode, `FREE_ONLY`).
- [claude_iam_architecture_threat_model.md](agent-outputs/claude_iam_architecture_threat_model.md) — STRIDE Threat Model e rascunho de IAM/RBAC (Rover-Claude).
