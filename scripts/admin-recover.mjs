#!/usr/bin/env node
/**
 * MeetStack Local Administrator Recovery CLI (Fase 1B.2.5)
 * Runs strictly locally on the host/container with direct database access.
 * Never exposed over HTTP.
 *
 * Usage:
 *   pnpm admin:recover --email admin@example.com
 */
import {
  createDatabase,
  databaseOptionsFromEnv,
  IdentityService,
  PostgresIdentityRepository,
} from "@meetstack/core/server";

const args = process.argv.slice(2);
const emailIdx = args.indexOf("--email");
const email = emailIdx >= 0 ? args[emailIdx + 1] : undefined;

if (!email) {
  console.error("Uso: pnpm admin:recover --email <email-do-administrador>");
  process.exit(1);
}

const dbOptions = databaseOptionsFromEnv(process.env);
if (!dbOptions) {
  console.error(
    "Erro: DATABASE_URL é obrigatório para recuperação local de administrador.",
  );
  process.exit(1);
}

const database = createDatabase({ ...dbOptions, max: 1 });
try {
  const repo = new PostgresIdentityRepository(database.db);
  const service = new IdentityService(repo);
  const result = await service.cliRecoverUser(email);
  console.log("=== MeetStack Local Admin Recovery ===");
  console.log(`User ID: ${result.userId}`);
  console.log(`Revoked active sessions: ${result.revokedSessions}`);
  console.log(`Expires at: ${result.expiresAt}`);
  console.log(`Single-use reset token: ${result.resetToken}`);
  console.log(
    "Use POST /api/auth/reset-password with this token to define a new password.",
  );
} catch (err) {
  console.error(
    "Falha na recuperação:",
    err instanceof Error ? err.message : String(err),
  );
  process.exitCode = 1;
} finally {
  await database.close();
}
