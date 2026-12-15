# MeetStack v0.2.0 — Foundation & Hardening (Notas de Lançamento)

## Visão Geral

O MeetStack `v0.2.0` consolida as fases de Foundation & Hardening (R1–R6), entregando autenticação IAM/RBAC, persistência atômica em JSON, Recovery Bundle v2.0.0, hardening de realtime e rate limiting, e builds de contêineres reproduzíveis.

## Destaques

- **Segurança & IAM/RBAC**: Sessões via cookie, proteção CSRF, validação de `TRUST_PROXY`, `CriticalRateLimiter` e RBAC em PostgreSQL (`0009`–`0010`) com proteção ao último administrador.
- **Persistência & Disaster Recovery**: `AtomicJsonStore` (`fsync` + rename atômico) para as 7 stores JSON duráveis, Recovery Bundle v2.0.0 coordenado (`database/`, `objects/`, `local-state/`, `configuration/`, `metadata/`, `manifest.json`, `checksums.sha256`), e upgrade/rollback `v0.1.2 → v0.2.0` validados.
- **Live Engagement & Local-First**: Todos os 5 módulos homologados (Live Presentations, Live Raffle, Live Quiz, Word Cloud, Mascot Racer) validados em 81 testes E2E (Campanhas A & B).
- **Segurança de Contêineres**: `meetstack-r6-api:0.2.0-rc` e `meetstack-r6-web:0.2.0-rc` analisados com Trivy `0.77.0` (**0 CVEs, 0 secrets**), com SBOMs CycloneDX e SPDX.

## Declaração de Capacidade

100 participantes simultâneos foram validados em um workload misto distribuído entre os cinco módulos, durante 120 minutos efetivos de steady state, no hardware de referência (44.644 operações HTTP, 0 erros, HTTP p95 89,37 ms, entrega realtime 9.440/9.440, crescimento de memória pós-warmup de +15,85%).

## Limitações Conhecidas

- Arquitetura de API de instância única (múltiplas réplicas da API não são suportadas).
- Backup exige quiescência de escritas nas 7 stores JSON duráveis.
- Ausência de transações distribuídas entre PostgreSQL, RustFS e stores JSON.
- Embeds externos dependem de disponibilidade de terceiros; o modo offline cobre cache do deck no StageView e continuidade do cronômetro.
- Probes de stress com 500 participantes não constituem capacidade homologada.
