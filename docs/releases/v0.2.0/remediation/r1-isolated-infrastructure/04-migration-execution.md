# Migration execution

The official command `pnpm --filter @meetstack/core db:migrate` ran with `DATABASE_URL` pointed to `127.0.0.1:55432`, the R1 PostgreSQL publication. Exit code: 0. A subsequent query reported 39 public tables. No migration was run against the existing database.
