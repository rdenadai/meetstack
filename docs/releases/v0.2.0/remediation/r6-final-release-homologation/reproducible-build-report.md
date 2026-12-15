# R6-E — Reproducible Build & Artifact Manifest

- **RC Build Commit:** `45a793fc87ff887d4a6e5440ef76861b911121f9`
- **RC Build Tree Hash:** `375cb40b2245a40874ffbfd25a3ecc99343cb200`
- **Lockfile SHA-256 (`pnpm-lock.yaml`):** `8e2bcbd67d6e5d69c473699ad19df0bba364ad94b112bef6f2ff888bfca5d887`
- **Build-Input Equivalence:** Runtime build inputs (`apps/`, `packages/`, `modules/`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `turbo.json`) unchanged between `45a793f` and final `release/v0.2.0` `HEAD`; only CI workflows, `infra/docker-compose.yml`, and R6 docs changed (see `git-consolidation.md`).

## Container Image IDs & Digests

- `meetstack-r6-api:0.2.0-rc`: `sha256:5db6605fe35d578fecd5aef356e9a2c03d54ed37df0bab2c60bab9324f1c1174`
- `meetstack-r6-web:0.2.0-rc`: `sha256:fc652f68d67bb0d4396f18a581a64a264d320bb3b93ceee8dfa33ad501e09a6d`
- `postgres:16-alpine`: `postgres@sha256:38fc304aa5b136f221507ef048367b45c83eb46f171b72bb944de128966a79d6`
- `redis:7-alpine`: `redis@sha256:7f7d30b7fdd09467bac58198a1f166dd69789d348d4fe859cccb20e0cf287fbe`
- `rustfs/rustfs:1.0.7`: `rustfs/rustfs@sha256:69bd3c4d8d79b74723bfd68c9fbd9085155d4d4b44a5a136d87502f3075cc68c`
- `cloudflare/cloudflared:2026.12.0`: `cloudflare/cloudflared@sha256:cfe98613e211b393c5dd7dfd7adc4d302a16d87d7601b5f193edf343cc1e0254`
