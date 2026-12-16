import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  AssignUserRoleInputSchema,
  CreateCustomRoleInputSchema,
  SetRolePermissionsInputSchema,
  SetUserRolesInputSchema,
  UpdateCustomRoleInputSchema,
  DuplicateRoleInputSchema,
} from "@meetstack/contracts";
import {
  IamError,
  type AuthorizationService,
  type RbacService,
  ROLE_TEMPLATES,
} from "@meetstack/core/server";

function handleRbacError(reply: FastifyReply, err: unknown) {
  if (err instanceof IamError) {
    return reply.code(err.statusCode).send({
      code: err.code,
      error: err.message,
    });
  }
  throw err;
}

function actorFromRequest(request: FastifyRequest) {
  if (!request.auth) {
    throw new IamError("Autenticação necessária.", "UNAUTHORIZED", 401);
  }
  return {
    userId: request.auth.userId,
    role: request.auth.role,
    ipAddress: request.ip,
  };
}

export function registerRbacRoutes(
  app: FastifyInstance,
  rbacService: RbacService | undefined,
  authorizationService: AuthorizationService | undefined,
): void {
  const ensureAvailable = (reply: FastifyReply): RbacService | null => {
    if (!rbacService || !authorizationService) {
      void reply.code(503).send({
        code: "RBAC_UNAVAILABLE",
        error: "Serviço RBAC indisponível.",
      });
      return null;
    }
    return rbacService;
  };

  // Self effective permissions (authenticated)
  app.get("/api/auth/me/permissions", async (request, reply) => {
    if (!ensureAvailable(reply)) return;
    if (!request.auth) {
      return reply.code(401).send({
        code: "UNAUTHORIZED",
        error: "Autenticação necessária.",
      });
    }
    const query = request.query as { workspaceId?: string } | undefined;
    const workspaceId =
      typeof query?.workspaceId === "string" &&
      query.workspaceId.trim().length > 0
        ? query.workspaceId.trim()
        : (request.auth.workspaceId ?? "global");
    const effective = await authorizationService!.getEffectivePermissions(
      request.auth.userId,
      workspaceId,
    );
    return reply.send(effective);
  });

  // List permission catalog
  app.get("/api/admin/permissions", async (_request, reply) => {
    const svc = ensureAvailable(reply);
    if (!svc) return;
    const permissions = await svc.listPermissions();
    return reply.send({ permissions });
  });

  // List all roles (system + custom)
  app.get("/api/admin/roles", async (_request, reply) => {
    const svc = ensureAvailable(reply);
    if (!svc) return;
    const roles = await svc.listRoles();
    return reply.send({ roles });
  });

  // Get single role by UUID or slug
  app.get<{ Params: { idOrSlug: string } }>(
    "/api/admin/roles/:idOrSlug",
    async (request, reply) => {
      const svc = ensureAvailable(reply);
      if (!svc) return;
      try {
        const role = await svc.getRole(request.params.idOrSlug);
        return reply.send({ role });
      } catch (err) {
        return handleRbacError(reply, err);
      }
    },
  );

  // Create custom role
  app.post("/api/admin/roles", async (request, reply) => {
    const svc = ensureAvailable(reply);
    if (!svc) return;
    const parsed = CreateCustomRoleInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        code: "VALIDATION_ERROR",
        error: "Dados inválidos para criação de role.",
        issues: parsed.error.issues,
      });
    }
    try {
      const role = await svc.createCustomRole(
        actorFromRequest(request),
        parsed.data,
      );
      return reply.code(201).send({ role });
    } catch (err) {
      return handleRbacError(reply, err);
    }
  });

  // Update custom role
  app.patch<{ Params: { idOrSlug: string } }>(
    "/api/admin/roles/:idOrSlug",
    async (request, reply) => {
      const svc = ensureAvailable(reply);
      if (!svc) return;
      const parsed = UpdateCustomRoleInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          code: "VALIDATION_ERROR",
          error: "Dados inválidos para atualização de role.",
          issues: parsed.error.issues,
        });
      }
      try {
        const role = await svc.updateCustomRole(
          actorFromRequest(request),
          request.params.idOrSlug,
          parsed.data,
        );
        return reply.send({ role });
      } catch (err) {
        return handleRbacError(reply, err);
      }
    },
  );

  app.get("/api/admin/role-templates", async (_request, reply) => {
    return reply.send({ templates: ROLE_TEMPLATES });
  });

  app.post<{ Params: { idOrSlug: string } }>(
    "/api/admin/roles/:idOrSlug/duplicate",
    async (request, reply) => {
      const svc = ensureAvailable(reply);
      if (!svc) return;
      const parsed = DuplicateRoleInputSchema.safeParse(request.body);
      if (!parsed.success)
        return reply.code(400).send({
          code: "VALIDATION_ERROR",
          error: "Dados inválidos para duplicação de role.",
          issues: parsed.error.issues,
        });
      try {
        const role = await svc.duplicateRole(
          actorFromRequest(request),
          request.params.idOrSlug,
          parsed.data,
        );
        return reply.code(201).send({ role });
      } catch (err) {
        return handleRbacError(reply, err);
      }
    },
  );

  // Delete custom role
  app.delete<{ Params: { idOrSlug: string } }>(
    "/api/admin/roles/:idOrSlug",
    async (request, reply) => {
      const svc = ensureAvailable(reply);
      if (!svc) return;
      try {
        await svc.deleteCustomRole(
          actorFromRequest(request),
          request.params.idOrSlug,
        );
        return reply.code(204).send();
      } catch (err) {
        return handleRbacError(reply, err);
      }
    },
  );

  // Replace permissions on a role
  app.put<{ Params: { idOrSlug: string } }>(
    "/api/admin/roles/:idOrSlug/permissions",
    async (request, reply) => {
      const svc = ensureAvailable(reply);
      if (!svc) return;
      const parsed = SetRolePermissionsInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          code: "VALIDATION_ERROR",
          error: "Lista de permissões inválida.",
          issues: parsed.error.issues,
        });
      }
      try {
        const role = await svc.setRolePermissions(
          actorFromRequest(request),
          request.params.idOrSlug,
          parsed.data,
        );
        return reply.send({ role });
      } catch (err) {
        return handleRbacError(reply, err);
      }
    },
  );

  // List users assigned to a role
  app.get<{ Params: { idOrSlug: string } }>(
    "/api/admin/roles/:idOrSlug/users",
    async (request, reply) => {
      const svc = ensureAvailable(reply);
      if (!svc) return;
      try {
        const users = await svc.listRoleUsers(request.params.idOrSlug);
        return reply.send({ users });
      } catch (err) {
        return handleRbacError(reply, err);
      }
    },
  );

  // Get effective permissions for a user
  app.get<{ Params: { id: string } }>(
    "/api/admin/users/:id/permissions",
    async (request, reply) => {
      const svc = ensureAvailable(reply);
      if (!svc) return;
      const query = request.query as { workspaceId?: string } | undefined;
      const workspaceId =
        typeof query?.workspaceId === "string" &&
        query.workspaceId.trim().length > 0
          ? query.workspaceId.trim()
          : "global";
      try {
        const effective = await svc.getUserEffectivePermissions(
          request.params.id,
          workspaceId,
        );
        return reply.send(effective);
      } catch (err) {
        return handleRbacError(reply, err);
      }
    },
  );

  // Assign a role to a user
  app.post<{ Params: { id: string } }>(
    "/api/admin/users/:id/roles",
    async (request, reply) => {
      const svc = ensureAvailable(reply);
      if (!svc) return;
      const parsed = AssignUserRoleInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          code: "VALIDATION_ERROR",
          error: "Dados inválidos para atribuição de role.",
          issues: parsed.error.issues,
        });
      }
      try {
        const effective = await svc.assignUserRole(
          actorFromRequest(request),
          request.params.id,
          parsed.data,
        );
        return reply.send(effective);
      } catch (err) {
        return handleRbacError(reply, err);
      }
    },
  );

  // Replace all roles of a user in a workspace
  app.put<{ Params: { id: string } }>(
    "/api/admin/users/:id/roles",
    async (request, reply) => {
      const svc = ensureAvailable(reply);
      if (!svc) return;
      const parsed = SetUserRolesInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          code: "VALIDATION_ERROR",
          error: "Lista de roles inválida.",
          issues: parsed.error.issues,
        });
      }
      try {
        const effective = await svc.setUserRoles(
          actorFromRequest(request),
          request.params.id,
          parsed.data,
        );
        return reply.send(effective);
      } catch (err) {
        return handleRbacError(reply, err);
      }
    },
  );

  // Remove a role from a user
  app.delete<{ Params: { id: string; roleIdOrSlug: string } }>(
    "/api/admin/users/:id/roles/:roleIdOrSlug",
    async (request, reply) => {
      const svc = ensureAvailable(reply);
      if (!svc) return;
      const query = request.query as { workspaceId?: string } | undefined;
      const workspaceId =
        typeof query?.workspaceId === "string" &&
        query.workspaceId.trim().length > 0
          ? query.workspaceId.trim()
          : "global";
      try {
        const effective = await svc.removeUserRole(
          actorFromRequest(request),
          request.params.id,
          request.params.roleIdOrSlug,
          workspaceId,
        );
        return reply.send(effective);
      } catch (err) {
        return handleRbacError(reply, err);
      }
    },
  );
}
