---
id: release-notes-v0.2.0
title: "Release Notes — v0.2.0"
description: "Notas de lançamento da v0.2.0 — Foundation & Hardening (GO WITH RESERVATIONS)"
category: whats-new
order: 1
locale: pt-BR
slug: release-notes-v0.2.0
keywords: ["release-notes-v0.2.0", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-15
sourcePath: docs/published/pt-BR/release-notes-v0.2.0.md
visibility: public
---

# Release Notes — v0.2.0

- **Versão:** `v0.2.0`
- **Nome da release:** Foundation & Hardening
- **Data:** 15 de dezembro de 2026
- **Estado de publicação:** Não publicado ainda (Candidato homologado com veredito **GO WITH RESERVATIONS**)

## Resumo das mudanças

A versão `v0.2.0` consolida o endurecimento estrutural, segurança de containers, persistência durável em disco, recuperação E2E e homologação operacional do MeetStack Event OS para operação single-process em modos locais (`local-db`, `local-redis`, `local-storage`).

## Destaques

- **Isolamento e segurança de containers:** builds multi-stage, usuários não-root, capabilities restritas, seccomp e 0 CVEs nas imagens próprias (`api` e `web`).
- **Recuperação E2E completa:** campanha R2 com **81/81 testes Playwright aprovados** (`PW_RETRIES=0`) e 8/8 portões de qualidade aprovados.
- **Recovery Bundle v2.0.0:** backup e restore coordenados (PostgreSQL, RustFS e 7 stores JSON locais em `/app/feature-state`) com escrita atômica e `fsync`.
- **Resiliência operacional (R5):** soak test nominal de 120 minutos com 100 participantes em 5 módulos (**44.644 operações, 0 erros**).

## Alterações por trilha (R1–R6)

### R1: Infraestrutura Isolada

- Ambiente de validação isolado com prefixo `meetstack-r1-` e portas dedicadas (`3100/3102`, `55432`, `56379`, `59000/59001`), preservando a instalação principal intacta.
- Builds multi-stage, usuários não-root, `cap_drop: ALL` (com `NET_BIND_SERVICE`), filesystem read-only onde aplicável, perfis seccomp, healthchecks e limites de CPU/memória.

### R2: Recuperação de Infraestrutura E2E

- Orquestração R2 com modos persistente e limpo (`make r2-up`, `r2-up-clean`, `r2-smoke`, `r2-test`, `r2-test-clean`, `r2-down`).
- Espera explícita por healthchecks antes das migrations e startup da API.
- Execução Playwright contra servidor externo (`3100/3102`) com **81/81 aprovados** nas campanhas A e B (`PW_RETRIES=0`).

### R3: Validação de Segurança e Endurecimento

- **R3-SEC-001:** removida confiança em `x-forwarded-proto` bruto em `isHttpsRequest`; uso exclusivo de `request.protocol` e `PUBLIC_URL`.
- **R3-SEC-002:** HSTS emitido apenas em requisições HTTPS, preservando o modo Local-First HTTP em LAN.
- **R3-SEC-003:** `CORS_ORIGIN=true` bloqueado quando `NODE_ENV === "production"` na API e no realtime.
- **R3-SEC-004:** segredos sintéticos isolados apenas em `infra/docker-compose.validation.yml`.

### R4: Persistência, Backup e Recuperação

- **Recovery Bundle v2.0.0:** scripts `scripts/backup.ts` e `scripts/restore.ts` parametrizados, com trava de proteção contra a stack principal e versão lida dinamicamente do `package.json`.
- **Stores locais consolidados:** todos os 7 stores JSON (`MEETSTACK_*_STORE`) mapeados para `/app/feature-state/*.json` com permissões `0700`/`0600` (`1001:1001`) e migração idempotente (`scripts/migrate-local-state.ts`).
- **Escrita atômica:** helper `writeJsonFileAtomic` com arquivo temporário no mesmo diretório, `fsyncSync`, `renameSync` e rollback em memória em caso de falha de disco.

### R5: Resiliência Operacional e Desempenho

- Soak test de 120 minutos com 100 participantes nos módulos Live Quiz, Word Cloud, Live Raffle, Mascot Racer e Core (sessões): **44.644 operações, 0 erros**.
- Orçamentos de latência atendidos: `p50 <= 100ms`, `p95 <= 300ms`, `p99 <= 1000ms`, `errorRate <= 0.5%`.

### R6: Homologação Final de Release

- **R6-REL-001:** 0 CVEs e 0 segredos nas imagens próprias; stack completa reduzida de 82 para 43 CRIT/HIGH; 12 SBOMs (CycloneDX + SPDX) e `SHA256SUMS.txt` verificados (`13/13 PASS`).
- **R6-REL-002:** CI reutilizável e job `e2e-validation` validados localmente com `actionlint` (exit 0) e **81/81 PASS**.
- **R6-REL-003:** instalação limpa isolada (`meetstack-r6-clean`) verificada em todas as rotas reais e integração PostgreSQL/RustFS (`9/9` testes).
- **R6-REL-004 / R6-REL-005 / R6-REL-006:** higiene Git consolidada, 5 de 6 testes condicionais executados ao vivo com sucesso e runbook de publicação preparado (não executado).

## Segurança

- `CVE-2025-68121` (`postgres:16-alpine` / `gosu`): comprovadamente não aplicável em runtime (apenas drop de privilégio + `execve`, sem uso de `crypto/tls`).
- Porta `2000` de métricas do túnel opcional `cloudflared` documentada com orientação de restrição a loopback/redes confiáveis em produção.
- Migrações de IAM/RBAC `0009_iam_identity.sql`, `0010_rbac_permissions.sql`, `0011_rbac_role_status_version.sql` e `0012_iam_username_and_password_changed.sql` e cookies `meetstack_session` (`HttpOnly`, `SameSite=Lax`, `Secure` para `__Host-`) aplicados.

## Compatibilidade

- Operação validada em instância **single-process** com modos locais (`local-db`, `local-redis`, `local-storage`).
- Modos externos (`DATABASE_MODE=external`, `REDIS_MODE=external`, `STORAGE_MODE=external`) requerem configuração manual e validação adicional no ambiente de destino.

## Upgrade e Rollback

- Caminho de upgrade `v0.1.2 -> v0.2.0` e rollback controlado validados em ambiente isolado R6 utilizando Recovery Bundle v2.0.0.
- Consulte [Upgrade, Rollback e Troubleshooting](?doc=upgrade-rollback-troubleshooting) e [Backup e Recovery](?doc=persistence-backup-recovery) antes de atualizar ambientes existentes.

## Limitações conhecidas e reservas

> [!IMPORTANT]
> **Veredito oficial: GO WITH RESERVATIONS (Não publicado ainda)**
>
> - **Reserva R-A:** risco residual de imagem base upstream (`CVE-2026-136270` na `libc6` do `cloudflare/cloudflared:2026.12.0` opcional), aguardando rebuild upstream Debian e aceite explícito do mantenedor no passo 4 do runbook.
> - **Reserva R-B:** débito de fixture pré-IAM em `apps/api/test/presentation-import.test.ts:309`, diferido para a `v0.2.1`.
> - **Capacidade:** o teste de estresse de **500 participantes (500-VU)** não foi homologado; não declarar capacidade garantida de 500 participantes. Consulte [Capacidade e Limitações](?doc=capacity-and-limitations).
> - **CI remoto:** validação remota do GitHub Actions (`ci.yml` e `security.yml`) executada no PR `#33` em `release/v0.2.0`.
