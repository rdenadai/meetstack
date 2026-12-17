import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import {
  AdminCreateUserInputSchema,
  AdminResetPasswordInputSchema,
  AdminUpdateUserInputSchema,
  AdminUserListQuerySchema,
  BootstrapInputSchema,
  ChangePasswordInputSchema,
  ForgotPasswordInputSchema,
  LoginInputSchema,
  ResetPasswordInputSchema,
  UpdateProfileInputSchema,
} from "@meetstack/contracts";
import {
  IamError,
  type AuthorizationService,
  type IdentityService,
  type RbacRepository,
} from "@meetstack/core/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";
import {
  assertValidCsrf,
  clearSessionCookie,
  extractSessionCookie,
  isLoopbackAddress,
  setSessionCookie,
} from "./auth-middleware.js";

function requestMeta(request: FastifyRequest) {
  const ua = request.headers["user-agent"];
  const hasForwarded = Boolean(
    request.headers["x-forwarded-for"] ||
    request.headers["cf-connecting-ip"] ||
    request.headers["x-real-ip"],
  );
  return {
    ipAddress: request.ip ?? null,
    userAgent: typeof ua === "string" ? ua.slice(0, 512) : null,
    isLoopback: isLoopbackAddress(request.socket?.remoteAddress),
    isProxied: hasForwarded,
  };
}

export function registerAuthRoutes(
  app: FastifyInstance,
  identityService: IdentityService | undefined,
  limiter: CriticalRateLimiter,
  isOriginAllowed: (origin?: string) => boolean,
  rbacHooks?: {
    rbacRepository?: RbacRepository;
    authorizationService?: AuthorizationService;
  },
): void {
  app.register(async (routes) => {
    routes.addHook("onRequest", async (_req, reply) => {
      reply.header("Cache-Control", "no-store");
    });

    routes.setErrorHandler((error, _request, reply) => {
      if (error instanceof z.ZodError) {
        return reply.code(400).send({
          code: "INVALID_INPUT",
          error: "Dados inválidos",
          details: error.flatten(),
        });
      }
      if (error instanceof IamError) {
        return reply.code(error.statusCode).send({
          code: error.code,
          error: error.message,
        });
      }
      const status =
        error instanceof Error &&
        "statusCode" in error &&
        typeof (error as { statusCode?: number }).statusCode === "number"
          ? (error as { statusCode: number }).statusCode
          : 500;
      if (status === 429) {
        return reply.code(429).send({
          code: "RATE_LIMITED",
          error: "Muitas tentativas. Tente novamente mais tarde.",
        });
      }
      return reply.code(503).send({
        code: "IDENTITY_UNAVAILABLE",
        error: "Serviço de identidade indisponível.",
      });
    });

    const ensureIdentity = (reply: FastifyReply): IdentityService | null => {
      if (!identityService) {
        void reply.code(503).send({
          code: "IDENTITY_PERSISTENCE_UNAVAILABLE",
          error: "Persistência de identidade indisponível (fail-closed).",
        });
        return null;
      }
      return identityService;
    };

    const requireAuthenticated = async (
      request: FastifyRequest,
      reply: FastifyReply,
      checkCsrf = false,
    ) => {
      const svc = ensureIdentity(reply);
      if (!svc) return null;
      const rawToken = extractSessionCookie(request);
      const authCtx = await svc.authenticateSession(rawToken);
      if (!authCtx) {
        void reply.code(401).send({
          code: "UNAUTHORIZED",
          error: "Autenticação necessária.",
        });
        return null;
      }
      request.auth = {
        userId: authCtx.user.id,
        role: authCtx.user.role,
        email: authCtx.user.email,
        name: authCtx.user.name,
        sessionId: authCtx.session.id,
        csrfSecret: authCtx.session.csrfSecret,
        mustChangePassword: authCtx.user.mustChangePassword,
      };
      if (checkCsrf && !assertValidCsrf(request, reply, isOriginAllowed)) {
        return null;
      }
      return { svc, authCtx };
    };

    const requireAdminActor = async (
      request: FastifyRequest,
      reply: FastifyReply,
      checkCsrf = false,
    ): Promise<{
      svc: IdentityService;
      actor: { userId: string | null; role: string };
    } | null> => {
      const svc = ensureIdentity(reply);
      if (!svc) return null;

      // Primary: authenticated IAM admin session
      const rawToken = extractSessionCookie(request);
      if (rawToken) {
        const authCtx = await svc.authenticateSession(rawToken);
        if (!authCtx) {
          void reply.code(401).send({
            code: "UNAUTHORIZED",
            error: "Sessão inválida ou expirada.",
          });
          return null;
        }
        request.auth = {
          userId: authCtx.user.id,
          role: authCtx.user.role,
          email: authCtx.user.email,
          name: authCtx.user.name,
          sessionId: authCtx.session.id,
          csrfSecret: authCtx.session.csrfSecret,
          mustChangePassword: authCtx.user.mustChangePassword,
        };
        if (authCtx.user.mustChangePassword) {
          void reply.code(403).send({
            code: "PASSWORD_CHANGE_REQUIRED",
            error: "Alteração obrigatória de senha pendente.",
          });
          return null;
        }
        if (authCtx.user.role !== "admin") {
          void reply.code(403).send({
            code: "FORBIDDEN",
            error: "Permissão de administrador necessária.",
          });
          return null;
        }
        if (checkCsrf && !assertValidCsrf(request, reply, isOriginAllowed)) {
          return null;
        }
        return { svc, actor: { userId: authCtx.user.id, role: "admin" } };
      }

      void reply.code(401).send({
        code: "UNAUTHORIZED",
        error: "Autenticação de administrador necessária.",
      });
      return null;
    };

    // -----------------------------------------------------------------------
    // 1B.2.2 — Bootstrap
    // -----------------------------------------------------------------------
    routes.get("/api/auth/bootstrap/status", async (_request, reply) => {
      const svc = ensureIdentity(reply);
      if (!svc) return;
      return svc.getBootstrapStatus();
    });

    routes.post("/api/auth/bootstrap", async (request, reply) => {
      const svc = ensureIdentity(reply);
      if (!svc) return;

      const quota = await limiter.consume(
        `auth:bootstrap:${request.ip}`,
        5,
        900,
      );
      if (!quota.allowed) {
        return reply
          .code(429)
          .header("Retry-After", String(quota.retryAfterSeconds))
          .send({
            code: "RATE_LIMITED",
            error:
              "Muitas tentativas de bootstrap. Aguarde antes de tentar novamente.",
          });
      }

      const body = BootstrapInputSchema.parse(request.body);
      const { user, rawToken, session } = await svc.bootstrapFirstAdmin(
        body,
        requestMeta(request),
      );
      setSessionCookie(request, reply, rawToken, session.expiresAt);
      return reply.code(201).send({
        user,
        csrfToken: session.csrfSecret,
      });
    });

    // -----------------------------------------------------------------------
    // 1B.2.3 — Authentication, Sessions & Profile
    // -----------------------------------------------------------------------
    routes.post("/api/auth/login", async (request, reply) => {
      const svc = ensureIdentity(reply);
      if (!svc) return;

      const body = LoginInputSchema.parse(request.body);
      const rawIdentifier = (body.identifier ?? body.email ?? "").trim();
      const normalizedIdentifier = rawIdentifier.toLowerCase();

      const rateLimited = (retryAfter: number) =>
        reply.code(429).header("Retry-After", String(retryAfter)).send({
          code: "RATE_LIMITED",
          error: "Muitas tentativas de login. Tente novamente mais tarde.",
        });
      const ipQuota = await limiter.consume(
        `auth:login:ip:${request.ip}`,
        10,
        900,
      );
      // A blocked IP must not burn the quota of the identifiers it targets,
      // otherwise it can lock out other users or flood the limiter.
      if (!ipQuota.allowed) return rateLimited(ipQuota.retryAfterSeconds);
      const identifierQuota = await limiter.consume(
        `auth:login:id:${normalizedIdentifier}`,
        10,
        900,
      );
      const resolvedUser = await svc
        .getRepository()
        .findUserByIdentifier(normalizedIdentifier);
      const userQuota = resolvedUser
        ? await limiter.consume(`auth:login:user:${resolvedUser.id}`, 10, 900)
        : { allowed: true, retryAfterSeconds: 0 };

      if (!identifierQuota.allowed || !userQuota.allowed)
        return rateLimited(
          Math.max(
            ipQuota.retryAfterSeconds,
            identifierQuota.retryAfterSeconds,
            userQuota.retryAfterSeconds,
          ),
        );

      const { user, rawToken, session } = await svc.login(
        body,
        requestMeta(request),
      );
      setSessionCookie(request, reply, rawToken, session.expiresAt);
      return reply.code(200).send({
        user,
        csrfToken: session.csrfSecret,
      });
    });

    routes.post("/api/auth/logout", async (request, reply) => {
      const ctx = await requireAuthenticated(request, reply, true);
      if (!ctx) return;
      await ctx.svc.logout(
        ctx.authCtx.session,
        ctx.authCtx.user.role,
        requestMeta(request),
      );
      rbacHooks?.authorizationService?.invalidateUser(ctx.authCtx.user.id);
      clearSessionCookie(request, reply);
      return { ok: true };
    });

    routes.get("/api/auth/me", async (request, reply) => {
      const ctx = await requireAuthenticated(request, reply, false);
      if (!ctx) return;
      return {
        user: ctx.authCtx.user,
        csrfToken: ctx.authCtx.session.csrfSecret,
      };
    });

    routes.post("/api/auth/change-password", async (request, reply) => {
      const ctx = await requireAuthenticated(request, reply, true);
      if (!ctx) return;

      const userQuota = await limiter.consume(
        `auth:change-password:user:${ctx.authCtx.user.id}`,
        5,
        900,
      );
      const ipQuota = await limiter.consume(
        `auth:change-password:ip:${request.ip}`,
        5,
        900,
      );
      if (!userQuota.allowed || !ipQuota.allowed) {
        const retryAfter = Math.max(
          userQuota.retryAfterSeconds,
          ipQuota.retryAfterSeconds,
        );
        return reply.code(429).header("Retry-After", String(retryAfter)).send({
          code: "RATE_LIMITED",
          error:
            "Muitas tentativas de alteração de senha. Tente novamente mais tarde.",
        });
      }

      const body = ChangePasswordInputSchema.parse(request.body);
      const { rawToken, session } = await ctx.svc.changePassword(
        ctx.authCtx,
        body,
        requestMeta(request),
      );
      rbacHooks?.authorizationService?.invalidateUser(ctx.authCtx.user.id);
      setSessionCookie(request, reply, rawToken, session.expiresAt);
      return { ok: true, csrfToken: session.csrfSecret };
    });

    routes.get("/api/auth/sessions", async (request, reply) => {
      const ctx = await requireAuthenticated(request, reply, false);
      if (!ctx) return;
      const sessions = await ctx.svc.listOwnSessions(ctx.authCtx);
      return { sessions };
    });

    routes.delete("/api/auth/sessions/:sessionId", async (request, reply) => {
      const ctx = await requireAuthenticated(request, reply, true);
      if (!ctx) return;
      const { sessionId } = z
        .object({ sessionId: z.string().uuid() })
        .parse(request.params);
      await ctx.svc.revokeOwnSession(
        ctx.authCtx,
        sessionId,
        requestMeta(request),
      );
      rbacHooks?.authorizationService?.invalidateUser(ctx.authCtx.user.id);
      if (sessionId === ctx.authCtx.session.id) {
        clearSessionCookie(request, reply);
      }
      return { ok: true };
    });

    routes.delete("/api/auth/sessions", async (request, reply) => {
      const ctx = await requireAuthenticated(request, reply, true);
      if (!ctx) return;
      const query = z
        .object({ keepCurrent: z.enum(["true", "false"]).optional() })
        .parse(request.query ?? {});
      const keepCurrent = query.keepCurrent === "true";
      const revokedCount = await ctx.svc.revokeAllOwnSessions(
        ctx.authCtx,
        keepCurrent,
        requestMeta(request),
      );
      rbacHooks?.authorizationService?.invalidateUser(ctx.authCtx.user.id);
      if (!keepCurrent) {
        clearSessionCookie(request, reply);
      }
      return { ok: true, revokedCount };
    });

    routes.patch("/api/auth/profile", async (request, reply) => {
      const ctx = await requireAuthenticated(request, reply, true);
      if (!ctx) return;
      if (ctx.authCtx.user.mustChangePassword) {
        void reply.code(403).send({
          code: "PASSWORD_CHANGE_REQUIRED",
          error: "É necessário alterar a senha antes de atualizar o perfil.",
          requestId: request.id,
        });
        return;
      }
      const rawBody =
        request.body !== null &&
        typeof request.body === "object" &&
        !Array.isArray(request.body)
          ? (request.body as Record<string, unknown>)
          : null;
      if (rawBody) {
        const forbiddenFields = [
          "role",
          "roles",
          "permissions",
          "status",
          "email",
          "mustChangePassword",
        ];
        if (forbiddenFields.some((field) => field in rawBody)) {
          return reply.code(403).send({
            code: "FORBIDDEN_PROFILE_FIELD",
            error:
              "Alteração de perfil de acesso ou campos protegidos não permitida.",
          });
        }
      }
      const body = UpdateProfileInputSchema.parse(request.body);
      const user = await ctx.svc.updateOwnProfile(
        ctx.authCtx,
        body,
        requestMeta(request),
      );
      return { user };
    });

    // -----------------------------------------------------------------------
    // 1B.2.5 — Password Recovery
    // -----------------------------------------------------------------------
    routes.post("/api/auth/forgot-password", async (request, reply) => {
      const svc = ensureIdentity(reply);
      if (!svc) return;

      const body = ForgotPasswordInputSchema.parse(request.body);
      const normalizedEmail = body.email.trim().toLowerCase();

      const ipQuota = await limiter.consume(
        `auth:forgot:ip:${request.ip}`,
        5,
        900,
      );
      const emailQuota = await limiter.consume(
        `auth:forgot:email:${normalizedEmail}`,
        5,
        900,
      );
      if (!ipQuota.allowed || !emailQuota.allowed) {
        return reply.code(429).send({
          code: "RATE_LIMITED",
          error:
            "Muitas solicitações de recuperação. Aguarde antes de tentar novamente.",
        });
      }

      const result = await svc.requestPasswordReset(
        body.email,
        requestMeta(request),
      );
      return reply.code(200).send(result);
    });

    routes.post("/api/auth/reset-password", async (request, reply) => {
      const svc = ensureIdentity(reply);
      if (!svc) return;

      const quota = await limiter.consume(
        `auth:reset:ip:${request.ip}`,
        10,
        900,
      );
      if (!quota.allowed) {
        return reply.code(429).send({
          code: "RATE_LIMITED",
          error: "Muitas tentativas de redefinição de senha.",
        });
      }

      const body = ResetPasswordInputSchema.parse(request.body);
      const { userId } = await svc.resetPasswordWithToken(
        body,
        requestMeta(request),
      );
      rbacHooks?.authorizationService?.invalidateUser(userId);
      clearSessionCookie(request, reply);
      return { ok: true };
    });

    // -----------------------------------------------------------------------
    // 1B.2.4 — Admin User Management Backend
    // -----------------------------------------------------------------------
    routes.post("/api/admin/users", async (request, reply) => {
      const ctx = await requireAdminActor(request, reply, true);
      if (!ctx) return;
      const body = AdminCreateUserInputSchema.parse(request.body);
      const user = await ctx.svc.adminCreateUser(
        ctx.actor,
        body,
        requestMeta(request),
      );
      await rbacHooks?.rbacRepository?.syncUserPrimaryRole(user.id, user.role);
      return reply.code(201).send({ user });
    });

    routes.get("/api/admin/users", async (request, reply) => {
      const ctx = await requireAdminActor(request, reply, false);
      if (!ctx) return;
      const query = AdminUserListQuerySchema.parse(request.query ?? {});
      const allUsers = await ctx.svc.adminListUsers();
      const filtered = allUsers.filter((user) => {
        const haystack =
          `${user.name} ${user.username} ${user.email}`.toLowerCase();
        return (
          (!query.search || haystack.includes(query.search.toLowerCase())) &&
          (!query.status || user.status === query.status) &&
          (!query.role || user.role === query.role)
        );
      });
      const start = (query.page - 1) * query.pageSize;
      const users = filtered.slice(start, start + query.pageSize);
      return {
        users,
        pagination: {
          page: query.page,
          pageSize: query.pageSize,
          total: filtered.length,
          totalPages: Math.ceil(filtered.length / query.pageSize),
        },
        summary: {
          total: allUsers.length,
          active: allUsers.filter((u) => u.status === "active").length,
          disabled: allUsers.filter((u) => u.status === "disabled").length,
          locked: allUsers.filter((u) => u.status === "locked").length,
        },
      };
    });

    routes.get("/api/admin/users/:id", async (request, reply) => {
      const ctx = await requireAdminActor(request, reply, false);
      if (!ctx) return;
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const user = await ctx.svc.adminGetUser(id);
      return { user };
    });

    routes.patch("/api/admin/users/:id", async (request, reply) => {
      const ctx = await requireAdminActor(request, reply, true);
      if (!ctx) return;
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const body = AdminUpdateUserInputSchema.parse(request.body);
      const user = await ctx.svc.adminUpdateUser(
        ctx.actor,
        id,
        body,
        requestMeta(request),
      );
      if (body.role) {
        await rbacHooks?.rbacRepository?.syncUserPrimaryRole(
          user.id,
          user.role,
        );
      }
      rbacHooks?.authorizationService?.invalidateUser(id);
      return { user };
    });

    routes.post("/api/admin/users/:id/activate", async (request, reply) => {
      const ctx = await requireAdminActor(request, reply, true);
      if (!ctx) return;
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const user = await ctx.svc.adminActivateUser(
        ctx.actor,
        id,
        requestMeta(request),
      );
      return { user };
    });

    routes.post("/api/admin/users/:id/disable", async (request, reply) => {
      const ctx = await requireAdminActor(request, reply, true);
      if (!ctx) return;
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const user = await ctx.svc.adminDisableUser(
        ctx.actor,
        id,
        requestMeta(request),
      );
      rbacHooks?.authorizationService?.invalidateUser(id);
      return { user };
    });

    routes.get("/api/admin/users/check-username", async (request, reply) => {
      const ctx = await requireAdminActor(request, reply, false);
      if (!ctx) return;
      const { username } = z
        .object({ username: z.string().trim().min(1).max(160) })
        .parse(request.query ?? {});
      return ctx.svc.checkUsernameAvailability(username);
    });

    routes.post(
      "/api/admin/users/:id/reset-password",
      async (request, reply) => {
        const ctx = await requireAdminActor(request, reply, true);
        if (!ctx) return;
        const quota = await limiter.consume(
          `auth:admin-reset:${ctx.actor.userId ?? request.ip}`,
          10,
          900,
        );
        if (!quota.allowed) {
          return reply
            .code(429)
            .header("Retry-After", String(quota.retryAfterSeconds))
            .send({
              code: "RATE_LIMITED",
              error:
                "Muitas redefinições de senha. Aguarde antes de tentar novamente.",
            });
        }
        const { id } = z
          .object({ id: z.string().uuid() })
          .parse(request.params);
        const body = AdminResetPasswordInputSchema.parse(request.body ?? {});
        const result = await ctx.svc.adminResetUserPassword(
          ctx.actor,
          id,
          body,
          requestMeta(request),
        );
        rbacHooks?.authorizationService?.invalidateUser(id);
        return result;
      },
    );

    routes.delete("/api/admin/users/:id/sessions", async (request, reply) => {
      const ctx = await requireAdminActor(request, reply, true);
      if (!ctx) return;
      const { id } = z.object({ id: z.string().uuid() }).parse(request.params);
      const revokedCount = await ctx.svc.adminRevokeUserSessions(
        ctx.actor,
        id,
        requestMeta(request),
      );
      rbacHooks?.authorizationService?.invalidateUser(id);
      return { ok: true, revokedCount };
    });
  });
}
