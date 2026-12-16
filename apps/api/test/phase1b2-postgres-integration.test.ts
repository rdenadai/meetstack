import { resolve } from "node:path";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import {
  createDatabase,
  IdentityService,
  PostgresIdentityRepository,
  BootstrapAlreadyCompletedError,
  InvalidResetTokenError,
  EmailAlreadyExistsError,
} from "@meetstack/core/server";

const testDbUrl = process.env.MEETSTACK_TEST_DATABASE_URL;

describe.skipIf(!testDbUrl)(
  "Phase 1B.2 — Real PostgreSQL IAM Integration & Concurrency",
  () => {
    let db: ReturnType<typeof createDatabase>;

    beforeAll(async () => {
      db = createDatabase({ connectionString: testDbUrl!, max: 5 });
      const migrationsFolder = resolve(
        import.meta.dirname,
        "../../../packages/core/drizzle",
      );
      // Run the real Drizzle migrator (0000 -> 0009_iam_identity) from scratch
      await migrate(db.db, { migrationsFolder });
      // Clean IAM tables in reverse FK order before test run
      await db.pool.query(
        "TRUNCATE TABLE system_bootstrap, iam_audit_logs, password_reset_tokens, auth_sessions, users CASCADE",
      );
    });

    afterAll(async () => {
      if (db) {
        await db.close();
      }
    });

    it("enforces atomic bootstrap concurrency, normalized email uniqueness, session revocation, and atomic reset token consumption on real PostgreSQL", async () => {
      const repo = new PostgresIdentityRepository(db.db);
      const svc = new IdentityService(repo);

      // 1. Real concurrent bootstrap race in PostgreSQL
      const results = await Promise.allSettled([
        svc.bootstrapFirstAdmin(
          {
            name: "PG Admin 1",
            email: "pgadmin1@example.com",
            password: "PostgresAdminPassword!2026",
          },
          { isLoopback: true },
        ),
        svc.bootstrapFirstAdmin(
          {
            name: "PG Admin 2",
            email: "pgadmin2@example.com",
            password: "PostgresAdminPassword!2026",
          },
          { isLoopback: true },
        ),
        svc.bootstrapFirstAdmin(
          {
            name: "PG Admin 3",
            email: "pgadmin3@example.com",
            password: "PostgresAdminPassword!2026",
          },
          { isLoopback: true },
        ),
      ]);

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(2);
      for (const rej of rejected) {
        if (rej.status === "rejected") {
          expect(rej.reason).toBeInstanceOf(BootstrapAlreadyCompletedError);
        }
      }

      const winner = (
        fulfilled[0] as PromiseFulfilledResult<
          Awaited<ReturnType<IdentityService["bootstrapFirstAdmin"]>>
        >
      ).value;

      // 2. Normalized email uniqueness constraint enforced by PostgreSQL
      await expect(
        svc.adminCreateUser(
          { userId: winner.user.id, role: "admin" },
          {
            name: "Duplicate Email",
            email: winner.user.email.toUpperCase(),
            password: "AnotherStrongPassword!2026",
            role: "viewer",
          },
        ),
      ).rejects.toBeInstanceOf(EmailAlreadyExistsError);

      // 3. Session authentication & immediate revocation persisted in PostgreSQL
      const authed = await svc.authenticateSession(winner.rawToken);
      expect(authed?.user.id).toBe(winner.user.id);

      // 4. Atomic concurrent password reset token consumption in PostgreSQL
      const recovery = await svc.cliRecoverUser(winner.user.email);
      // Session already revoked by CLI recovery
      expect(await svc.authenticateSession(winner.rawToken)).toBeNull();

      const resetRace = await Promise.allSettled([
        svc.resetPasswordWithToken({
          token: recovery.resetToken,
          newPassword: "ResetPasswordOne!2026",
        }),
        svc.resetPasswordWithToken({
          token: recovery.resetToken,
          newPassword: "ResetPasswordTwo!2026",
        }),
      ]);

      const resetOk = resetRace.filter((r) => r.status === "fulfilled");
      const resetFail = resetRace.filter((r) => r.status === "rejected");
      expect(resetOk).toHaveLength(1);
      expect(resetFail).toHaveLength(1);
      if (resetFail[0]?.status === "rejected") {
        expect(resetFail[0].reason).toBeInstanceOf(InvalidResetTokenError);
      }

      // 5. Audit logs persisted in iam_audit_logs
      const logs = await repo.listAuditLogs(20);
      expect(logs.length).toBeGreaterThanOrEqual(3);
    });
  },
);
