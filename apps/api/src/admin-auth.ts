import { timingSafeEqual } from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";

function readHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const value = headers[name];
  if (Array.isArray(value)) return value[0];
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

/**
 * Administrative session guard backed strictly by server-verified IAM sessions
 * (populated by registerAuthSessionHook) + CSRF on mutating requests.
 * Legacy static MEETSTACK_ADMIN_TOKEN authentication has been permanently removed
 * in Phase 1B.3 (closing F-011).
 */
export function requireAdmin(
  request: FastifyRequest,
  reply: FastifyReply,
): boolean {
  if (!request.auth) {
    void reply.code(401).send({
      error: "Autenticação administrativa necessária.",
      code: "UNAUTHORIZED",
      requestId: request.id,
    });
    return false;
  }

  if (request.auth.mustChangePassword) {
    void reply.code(403).send({
      error: "Alteração obrigatória de senha pendente.",
      code: "PASSWORD_CHANGE_REQUIRED",
      requestId: request.id,
    });
    return false;
  }

  if (request.auth.role !== "admin") {
    void reply.code(403).send({
      error: "Permissão administrativa insuficiente.",
      code: "PERMISSION_DENIED",
      requestId: request.id,
    });
    return false;
  }

  const method = request.method.toUpperCase();
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const supplied = readHeader(request.headers, "x-csrf-token");
    const expected = request.auth.csrfSecret;
    if (
      !supplied ||
      supplied.length !== expected.length ||
      !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
    ) {
      void reply.code(403).send({
        error: "Token CSRF inválido ou ausente.",
        code: "CSRF_TOKEN_INVALID",
        requestId: request.id,
      });
      return false;
    }
  }

  return true;
}
