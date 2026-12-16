import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { SystemRoleSlug } from "@meetstack/contracts";
import {
  timingSafeEqualString,
  type IdentityService,
} from "@meetstack/core/server";

export const SESSION_COOKIE_NAME = "meetstack_session";
export const HOST_SESSION_COOKIE_NAME = "__Host-meetstack_session";

export interface RequestAuthContext {
  userId: string;
  role: SystemRoleSlug;
  email: string;
  name: string;
  sessionId: string;
  csrfSecret: string;
  mustChangePassword: boolean;
  workspaceId?: string;
}

declare module "fastify" {
  interface FastifyRequest {
    auth?: RequestAuthContext;
  }
}

export function parseCookieHeader(
  header: string | undefined,
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq <= 0) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

export function extractSessionCookie(
  request: FastifyRequest,
): string | undefined {
  const cookies = parseCookieHeader(request.headers.cookie);
  return cookies[HOST_SESSION_COOKIE_NAME] || cookies[SESSION_COOKIE_NAME];
}

export function isHttpsRequest(request: FastifyRequest): boolean {
  return request.protocol === "https";
}

export function isLoopbackAddress(ip: string | undefined): boolean {
  if (!ip) return false;
  return (
    ip === "127.0.0.1" ||
    ip === "::1" ||
    ip === "::ffff:127.0.0.1" ||
    ip === "localhost"
  );
}

export function setSessionCookie(
  request: FastifyRequest,
  reply: FastifyReply,
  rawToken: string,
  expiresAt: Date,
): void {
  const secure = isHttpsRequest(request);
  const name = secure ? HOST_SESSION_COOKIE_NAME : SESSION_COOKIE_NAME;
  const maxAge = Math.max(
    0,
    Math.floor((expiresAt.getTime() - Date.now()) / 1000),
  );
  const parts = [
    `${name}=${encodeURIComponent(rawToken)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
  ];
  if (secure) {
    parts.push("Secure");
    reply.header(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains",
    );
  }
  reply.header("Set-Cookie", parts.join("; "));
}

export function clearSessionCookie(
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  const secure = isHttpsRequest(request);
  const cookies = [
    `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`,
  ];
  if (secure) {
    cookies.push(
      `${HOST_SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0`,
    );
  }
  reply.header("Set-Cookie", cookies);
}

export function assertValidCsrf(
  request: FastifyRequest,
  reply: FastifyReply,
  isOriginAllowed: (origin?: string) => boolean,
): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return true;
  }
  if (!request.auth) {
    void reply.code(401).send({
      code: "UNAUTHORIZED",
      error: "Autenticação necessária.",
    });
    return false;
  }

  const originHeader = request.headers.origin;
  if (typeof originHeader === "string" && !isOriginAllowed(originHeader)) {
    void reply.code(403).send({
      code: "CSRF_ORIGIN_DENIED",
      error: "Origem não autorizada para requisição autenticada.",
    });
    return false;
  }

  const rawCsrf = request.headers["x-csrf-token"];
  const supplied = Array.isArray(rawCsrf) ? rawCsrf[0] : rawCsrf;
  if (
    !supplied ||
    !timingSafeEqualString(supplied.trim(), request.auth.csrfSecret)
  ) {
    void reply.code(403).send({
      code: "CSRF_TOKEN_INVALID",
      error: "Token CSRF inválido ou ausente.",
    });
    return false;
  }

  return true;
}

export function registerAuthSessionHook(
  app: FastifyInstance,
  identityService: IdentityService | undefined,
): void {
  app.addHook("onRequest", async (request) => {
    // Legacy route adapters still read this header. Only forward verified IAM scope.
    delete request.headers["x-workspace-id"];
    if (!identityService) return;
    const rawToken = extractSessionCookie(request);
    if (!rawToken) return;
    try {
      const ctx = await identityService.authenticateSession(rawToken);
      if (!ctx) return;
      request.auth = {
        userId: ctx.user.id,
        workspaceId: "default",
        role: ctx.user.role,
        email: ctx.user.email,
        name: ctx.user.name,
        sessionId: ctx.session.id,
        csrfSecret: ctx.session.csrfSecret,
        mustChangePassword: ctx.user.mustChangePassword,
      };
      if (request.auth.workspaceId) {
        request.headers["x-workspace-id"] = request.auth.workspaceId;
      }
    } catch {
      // Fail closed: do not populate request.auth if identity store is unavailable
      request.auth = undefined;
    }
  });
}
