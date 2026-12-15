# R6-D — Versioning Policy & Internal Package Rationale (R6-REL-004)

## 1. Release Distribution Version (`0.2.0`)

- Root workspace (`package.json`): `0.2.0`
- Deployable backend (`apps/api/package.json`): `0.2.0` (verified at runtime via `/health/live` and `/health/ready`)
- Deployable frontend (`apps/web/package.json`): `0.2.0`

## 2. Internal Workspace Packages (`0.1.0`) — Explicit Policy

The 10 private internal workspace packages (`@meetstack/config`, `@meetstack/contracts`, `@meetstack/core`, `@meetstack/realtime`, `@meetstack/ui`, `@meetstack/module-crm`, `@meetstack/module-live-interactions`, `@meetstack/module-live-presentations`, `@meetstack/module-live-raffle`, `@meetstack/module-mascot-racer`) intentionally remain at `0.1.0`:

- They are **private monorepo workspaces** consumed exclusively via `workspace:*` protocol and are **not published** to npm.
- MeetStack follows **independent internal workspace versioning**: the product/distribution release version (`0.2.0`) is governed at root + deployable apps (`apps/api`, `apps/web`), avoiding artificial version churn across internal packages unless a breaking internal package contract requires a dedicated workspace bump.
- Historical `v0.1.2` commits and tags remain untouched.
