---
id: deployment-docker-network
title: "Deployment — Network and Docker Compose"
description: "MeetStack deployment guide, Docker Compose network, environment variables and Local-First mode."
category: infrastructure
order: 2
locale: en
slug: deployment-docker-network
keywords: ["deployment-docker-network", "meetstack", "v0.2.0"]
audience: organizer, operator, developer
maturity: stable
since: 0.2.0
lastUpdated: 2026-12-16
sourcePath: docs/published/en/deployment-docker-network.md
visibility: public
---

# Deployment — Network and Docker Compose

MeetStack deployment guide, Docker Compose network, environment variables, and Local-First operation.

## Docker Compose Layout

| File                                  | Purpose                                                        |
| :------------------------------------ | :------------------------------------------------------------- |
| `infra/docker-compose.yml`            | Base stack, profiles, healthchecks, and persistent volumes     |
| `infra/docker-compose.dev.yml`        | Debug ports for local development                              |
| `infra/docker-compose.prod.yml`       | Hardened production overrides (no API/Web host ports, logging) |
| `infra/docker-compose.validation.yml` | Isolated R1 validation environment on loopback-only ports      |
| `infra/docker-compose.r5.yml`         | Isolated R5 performance/soak environment                       |
| `infra/.env.example`                  | Template for `infra/.env` (copy before starting Compose)       |

The Makefile composes the main stack with `--project-name meetstack --env-file infra/.env -f infra/docker-compose.yml` and selects profiles from `DATABASE_MODE`, `REDIS_MODE`, `STORAGE_MODE`, and `TUNNEL_MODE`.

### Service Profiles

| Profile         | Enabled when                   | Service                                 |
| :-------------- | :----------------------------- | :-------------------------------------- |
| `local-db`      | `DATABASE_MODE=local`          | PostgreSQL 16 (`postgres`)              |
| `local-redis`   | `REDIS_MODE=local`             | Redis 7 (`redis`)                       |
| `local-storage` | `STORAGE_MODE=local`           | RustFS S3-compatible storage (`rustfs`) |
| `tunnel`        | `TUNNEL_MODE=quick` or `named` | Cloudflare Tunnel (`tunnel`)            |

External modes do not start local service containers; the API connects to the configured external endpoint instead. The `api` and `web` services are always part of the base stack.

### Network and Ports

All services communicate through the `meetstack-network` bridge:

```text
meetstack-network (bridge)
├── api (Fastify)         internal :3001   host ${API_PORT:-3002} -> 3001
├── web (Nginx + SPA)     internal :8080   host ${WEB_PORT:-3000} -> 8080
├── postgres              internal :5432   (no host port in base stack)
├── redis                 internal :6379   (no host port in base stack)
├── rustfs                internal :9000/9001 (no host port in base stack)
└── tunnel                metrics :2000    host ${TUNNEL_METRICS_PORT:-2000} -> 2000
```

- `apps/web` is served by Nginx Unprivileged (`nginx-unprivileged:alpine`) and proxies `/api` and `/socket.io` to `api`.
- `meetstack-network` uses the fixed subnet `10.213.47.0/24`; `web` (`10.213.47.10`) and `tunnel` (`10.213.47.11`) have fixed addresses and are the API's default `TRUST_PROXY`, so login rate limits see the real client IP from `X-Forwarded-For`. If you change the subnet or put another proxy in front of the API, set `TRUST_PROXY` to match.
- The production override removes published API, Web, and tunnel metrics host ports (`ports: !reset []`); access is intended through the tunnel or a reverse proxy.
- The base tunnel service publishes the metrics port; outside the production override restrict it to loopback or block it with the host firewall. Never expose PostgreSQL, Redis, or RustFS directly to the public internet.
- The development override adds debugging ports for Postgres/Redis/API/Web on separate host ports; do not use it as a production profile.

## Critical Environment Variables

Copy `infra/.env.example` to `infra/.env` and adjust values. Never commit `infra/.env` or real credentials.

### Database

```env
DATABASE_MODE=local
DATABASE_URL=postgres://meetstack:<password>@postgres:5432/meetstack
# external mode example:
# DATABASE_MODE=external
# DATABASE_URL=postgres://<user>:<password>@<db-host>:5432/meetstack
```

### Redis

```env
REDIS_MODE=local
REDIS_URL=redis://redis:6379
# external mode requires strict mode and TLS as appropriate:
# REDIS_MODE=external
# REDIS_URL=rediss://<user>:<password>@<redis-host>:6379
# REDIS_STRICT_MODE=true
```

### Storage (S3/RustFS)

```env
STORAGE_MODE=local
S3_ENDPOINT=http://rustfs:9000
S3_PUBLIC_ENDPOINT=http://localhost:9000
S3_BUCKET=meetstack
S3_ACCESS_KEY_ID=<access-key>
S3_SECRET_ACCESS_KEY=<secret-key>

# external mode example (HTTPS required):
# STORAGE_MODE=external
# S3_ENDPOINT=https://<s3-endpoint>
# S3_BUCKET=<bucket>
```

`STORAGE_MODE=off` disables object storage. External modes require HTTPS endpoints; invalid or partial credentials are rejected at startup by Zod validation.

### Public URL and Cloudflare Tunnel

```env
PUBLIC_URL=https://meetstack.example.com
LAN_URL=http://192.168.1.10:3000
TUNNEL_MODE=quick        # off | auto | quick | named
TUNNEL_TOKEN=            # required for TUNNEL_MODE=named
```

- `PUBLIC_URL` is the canonical URL used for participant QR Codes; `LAN_URL` is the private LAN URL.
- `TUNNEL_MODE=off` keeps the stack local-only, `auto` resolves `PUBLIC_URL`/active tunnel, `quick` uses a Cloudflare Quick Tunnel, and `named` requires `TUNNEL_TOKEN`.
- Runtime variables are validated by Zod in `apps/api/src/env.ts`; environment validation failures stop API startup without printing secret values.

## Local-First Mode

Local-First operation keeps the core live experience on the venue network:

- **Stage**: native decks and pre-cached slides continue navigating (keyboard, blackout `B`, timer) if internet drops.
- **QR Code and links**: generated from `PUBLIC_URL`/`LAN_URL`; no external URL shortener required.
- **Participants**: connect over the venue LAN to the host on `WEB_PORT` (default 3000).
- **Realtime**: HTTP and Socket.IO stay inside `meetstack-network` between containers and over LAN to clients.
- **External embeds (Google Slides/Canva) and external S3** depend on internet availability; realtime interaction features require the API.

## Access from the Local Network (LAN)

```bash
ip addr show docker0   # or find the host LAN IP
```

Open `http://<host-lan-ip>:3000` for the web app. Set `PUBLIC_URL` or `LAN_URL` in `infra/.env` to the reachable LAN address before generating QR Codes for participants.

## Diagrams

### Network Architecture

```mermaid
flowchart LR
  subgraph Net["meetstack-network (bridge)"]
    API["api (Fastify :3001)"]
    WEB["web (Nginx :8080)"]
    PG[(postgres :5432)]
    REDIS[(redis :6379)]
    RUSTFS[(rustfs :9000)]
    CF["tunnel (optional)"]
  end

  Browser["Browser / Mobile"] -->|host port ${WEB_PORT} or reverse proxy| WEB
  Browser -->|optional host API port| API
  WEB -->|proxy /api and /socket.io| API
  API --> PG
  API --> REDIS
  API --> RUSTFS
  API --> CF
```

### HTTP Request Flow

```mermaid
sequenceDiagram
  participant C as Client (Browser/Mobile)
  participant W as Nginx (web container)
  participant A as API (Fastify)
  participant PG as PostgreSQL
  participant R as Redis
  C->>W: HTTP(S) request
  W->>A: Proxy /api or /socket.io
  A->>PG: SQL queries
  A->>R: Cache / pub-sub
  A-->>W: Response / Socket.IO event
  W-->>C: Response
```
