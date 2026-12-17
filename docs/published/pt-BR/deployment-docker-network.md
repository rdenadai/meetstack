---
id: deployment-docker-network
title: "Deploy — Rede e Docker Compose"
description: "Guia de deploy, rede Docker Compose, variáveis de ambiente e modo Local-First do MeetStack."
category: infrastructure
order: 2
locale: pt-BR
slug: deployment-docker-network
keywords: ["deployment-docker-network", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/pt-BR/deployment-docker-network.md
visibility: public
---

# Deploy — Rede e Docker Compose

Guia de deploy do MeetStack, rede Docker Compose, variáveis de ambiente e operação Local-First.

## Layout do Docker Compose

| Arquivo                               | Finalidade                                                              |
| :------------------------------------ | :---------------------------------------------------------------------- |
| `infra/docker-compose.yml`            | Stack base, profiles, healthchecks e volumes persistentes               |
| `infra/docker-compose.dev.yml`        | Portas de depuração para desenvolvimento local                          |
| `infra/docker-compose.prod.yml`       | Overrides de produção endurecidos (sem portas API/Web no host, logging) |
| `infra/docker-compose.validation.yml` | Ambiente isolado de validação R1 com portas somente em loopback         |
| `infra/docker-compose.r5.yml`         | Ambiente isolado de performance/soak R5                                 |
| `infra/.env.example`                  | Template para `infra/.env` (copie antes de iniciar o Compose)           |

O Makefile compõe a stack principal com `--project-name meetstack --env-file infra/.env -f infra/docker-compose.yml` e seleciona profiles a partir de `DATABASE_MODE`, `REDIS_MODE`, `STORAGE_MODE` e `TUNNEL_MODE`.

### Perfis de Serviço

| Perfil          | Ativado quando                 | Serviço                                 |
| :-------------- | :----------------------------- | :-------------------------------------- |
| `local-db`      | `DATABASE_MODE=local`          | PostgreSQL 16 (`postgres`)              |
| `local-redis`   | `REDIS_MODE=local`             | Redis 7 (`redis`)                       |
| `local-storage` | `STORAGE_MODE=local`           | Storage S3-compatível RustFS (`rustfs`) |
| `tunnel`        | `TUNNEL_MODE=quick` ou `named` | Cloudflare Tunnel (`tunnel`)            |

Modos externos não iniciam containers locais; a API conecta ao endpoint externo configurado. Os serviços `api` e `web` fazem sempre parte da stack base.

### Rede e Portas

Todos os serviços se comunicam pela bridge `meetstack-network`:

```text
meetstack-network (bridge)
├── api (Fastify)         interno :3001   host ${API_PORT:-3002} -> 3001
├── web (Nginx + SPA)     interno :8080   host ${WEB_PORT:-3000} -> 8080
├── postgres              interno :5432   (sem porta no host na stack base)
├── redis                 interno :6379   (sem porta no host na stack base)
├── rustfs                interno :9000/9001 (sem porta no host na stack base)
└── tunnel                métricas :2000  host ${TUNNEL_METRICS_PORT:-2000} -> 2000
```

- `apps/web` é servido por Nginx Unprivileged (`nginx-unprivileged:alpine`) e faz proxy de `/api` e `/socket.io` para `api`.
- `meetstack-network` usa a sub-rede fixa `10.213.47.0/24`; `web` (`10.213.47.10`) e `tunnel` (`10.213.47.11`) têm endereços fixos e são o `TRUST_PROXY` padrão da API, para que os limites de login vejam o IP real do cliente via `X-Forwarded-For`. Se mudar a sub-rede ou colocar outro proxy na frente da API, ajuste `TRUST_PROXY`.
- O override de produção remove as portas publicadas de API, Web e métricas do túnel no host (`ports: !reset []`); o acesso deve ocorrer pelo túnel ou por proxy reverso.
- O serviço de túnel da base publica a porta de métricas; fora do override de produção restrinja-a a loopback ou bloqueie via firewall do host. Nunca exponha PostgreSQL, Redis ou RustFS diretamente à internet.
- O override de desenvolvimento adiciona portas de depuração para Postgres/Redis/API/Web em portas separadas do host; não use como perfil de produção.

## Variáveis de Ambiente Críticas

Copie `infra/.env.example` para `infra/.env` e ajuste os valores. Nunca faça commit de `infra/.env` ou credenciais reais.

### Banco de Dados

```env
DATABASE_MODE=local
DATABASE_URL=postgres://meetstack:<password>@postgres:5432/meetstack
# exemplo em modo externo:
# DATABASE_MODE=external
# DATABASE_URL=postgres://<user>:<password>@<db-host>:5432/meetstack
```

### Redis

```env
REDIS_MODE=local
REDIS_URL=redis://redis:6379
# modo externo exige strict mode e TLS conforme aplicável:
# REDIS_MODE=external
# REDIS_URL=rediss://<user>:<password>@<redis-host>:6379
# REDIS_STRICT_MODE=true
```

### Armazenamento (S3/RustFS)

```env
STORAGE_MODE=local
S3_ENDPOINT=http://rustfs:9000
S3_PUBLIC_ENDPOINT=http://localhost:9000
S3_BUCKET=meetstack
S3_ACCESS_KEY_ID=<access-key>
S3_SECRET_ACCESS_KEY=<secret-key>

# exemplo em modo externo (HTTPS obrigatório):
# STORAGE_MODE=external
# S3_ENDPOINT=https://<s3-endpoint>
# S3_BUCKET=<bucket>
```

`STORAGE_MODE=off` desativa o object storage. Modos externos exigem endpoints HTTPS; credenciais inválidas ou incompletas são rejeitadas no startup pela validação Zod.

### URL pública e Cloudflare Tunnel

```env
PUBLIC_URL=https://meetstack.example.com
LAN_URL=http://192.168.1.10:3000
TUNNEL_MODE=quick        # off | auto | quick | named
TUNNEL_TOKEN=            # obrigatório para TUNNEL_MODE=named
```

- `PUBLIC_URL` é a URL canônica usada em QR Codes de participantes; `LAN_URL` é a URL privada da LAN.
- `TUNNEL_MODE=off` mantém a stack somente local, `auto` resolve `PUBLIC_URL`/túnel ativo, `quick` usa Cloudflare Quick Tunnel e `named` exige `TUNNEL_TOKEN`.
- As variáveis de runtime são validadas por Zod em `apps/api/src/env.ts`; falhas de validação impedem o startup da API sem imprimir valores secretos.

## Modo Local-First

A operação Local-First mantém a experiência ao vivo na rede do local:

- **Telão**: decks nativos e slides em cache continuam navegando (teclado, blackout `B`, cronômetro) se a internet cair.
- **QR Code e links**: gerados a partir de `PUBLIC_URL`/`LAN_URL`; não exigem encurtador externo.
- **Participantes**: conectam pela LAN do evento ao host na `WEB_PORT` (padrão 3000).
- **Realtime**: HTTP e Socket.IO ficam dentro de `meetstack-network` entre containers e via LAN para clientes.
- **Embeds externos (Google Slides/Canva) e S3 externo** dependem de internet; recursos de interação em tempo real exigem a API.

## Acesso pela Rede Local (LAN)

```bash
ip addr show docker0   # ou identifique o IP LAN do host
```

Abra `http://<ip-lan-do-host>:3000` para a aplicação web. Defina `PUBLIC_URL` ou `LAN_URL` em `infra/.env` para o endereço LAN alcançável antes de gerar QR Codes para participantes.

## Diagramas

### Arquitetura de Rede

```mermaid
flowchart LR
  subgraph Net["meetstack-network (bridge)"]
    API["api (Fastify :3001)"]
    WEB["web (Nginx :8080)"]
    PG[(postgres :5432)]
    REDIS[(redis :6379)]
    RUSTFS[(rustfs :9000)]
    CF["tunnel (opcional)"]
  end

  Browser["Browser / Celular"] -->|porta host ${WEB_PORT} ou proxy reverso| WEB
  Browser -->|porta opcional da API no host| API
  WEB -->|proxy /api e /socket.io| API
  API --> PG
  API --> REDIS
  API --> RUSTFS
  API --> CF
```

### Fluxo de Requisição HTTP

```mermaid
sequenceDiagram
  participant C as Cliente (Browser/Celular)
  participant W as Nginx (container web)
  participant A as API (Fastify)
  participant PG as PostgreSQL
  participant R as Redis
  C->>W: Requisição HTTP(S)
  W->>A: Proxy /api ou /socket.io
  A->>PG: Consultas SQL
  A->>R: Cache / pub-sub
  A-->>W: Resposta / evento Socket.IO
  W-->>C: Resposta
```
