# R2-E E2E architecture decision

## Decision

Mascot Racer contract specs using `engagementFixture` are classified as
`MOCKED_FUNCTIONAL`. Browser API calls and direct setup/assertion calls use
the same in-memory Fastify instance through `context.route` and
`fixture.request`/`api.inject`. They do not query the Docker API for domain
state.

`mascot-racer-v3-renderer` remains `REAL_INTEGRATION_E2E`: it does not use the
in-memory fixture and runs against the configured isolated servers.

Universal Presentation and Presentation Beta specs that use fixture-backed
UI flows are also `MOCKED_FUNCTIONAL`; external import responses are mocked
only at the documented endpoint while the UI state remains local to the
scenario.

Live Quiz and Live Engagement specs that use `engagementFixture` are also
`MOCKED_FUNCTIONAL`. Their Socket.IO requests are deliberately aborted; the
HTTP polling fallback and direct fixture requests use the same isolated
Fastify instance. They do not validate Socket.IO delivery. Socket.IO delivery
must be covered by a separate `REAL_INTEGRATION_E2E` scenario against the
isolated Docker API.

## Rules

- `context.route` and `fixture.request` must share one state authority.
- Direct `page.request` calls are not used for fixture-backed domain state.
- Real integration tests must use the isolated Docker API and its own request
  context, without fixture interception.
- Fixture-backed tests must not connect Socket.IO to the Docker API; the
  fixture blocks `/socket.io/**` and relies on the documented HTTP fallback.
- Authentication remains official: login creates the session, `/api/auth/me`
  supplies identity and CSRF, and RBAC/CSRF remain enabled.

This prevents a browser backed by in-memory state from being verified against
the unrelated Docker API state.
