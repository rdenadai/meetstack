import type {
  AssignUserRoleInput,
  CreateCustomRoleInput,
  DuplicateRoleInput,
  EffectivePermissions,
  PermissionDescriptor,
  PermissionKey,
  RoleRecord,
  SetRolePermissionsInput,
  SetUserRolesInput,
  SystemRoleSlug,
  UpdateCustomRoleInput,
} from "@meetstack/contracts";
import { IamError, UserNotFoundError } from "./errors.js";
import type { AuthorizationService } from "./authorization.js";
import {
  ESSENTIAL_ADMIN_PERMISSIONS,
  PERMISSION_CATALOG,
} from "./rbac-catalog.js";
import type { RbacRepository, RoleUserSummary } from "./rbac-repository.js";
import type { IdentityRepository } from "./repository.js";

export interface RbacActorContext {
  userId: string;
  role: SystemRoleSlug;
  ipAddress?: string | null;
}

export class RbacService {
  constructor(
    private readonly rbacRepo: RbacRepository,
    private readonly identityRepo: IdentityRepository,
    private readonly authz: AuthorizationService,
  ) {}

  async listRoles(): Promise<RoleRecord[]> {
    return this.rbacRepo.listRoles();
  }

  async getRole(idOrSlug: string): Promise<RoleRecord> {
    const role = await this.rbacRepo.findRoleByIdOrSlug(idOrSlug);
    if (!role) {
      throw new IamError("Role não encontrada.", "ROLE_NOT_FOUND", 404);
    }
    return role;
  }

  async listPermissions(): Promise<PermissionDescriptor[]> {
    return this.rbacRepo.listPermissions();
  }

  async listRoleUsers(idOrSlug: string): Promise<RoleUserSummary[]> {
    const role = await this.getRole(idOrSlug);
    return this.rbacRepo.listRoleUsers(role.id);
  }

  async getUserEffectivePermissions(
    userId: string,
    workspaceId = "global",
  ): Promise<EffectivePermissions> {
    const user = await this.identityRepo.findUserById(userId);
    if (!user) throw new UserNotFoundError();
    return this.authz.getEffectivePermissions(userId, workspaceId);
  }

  private async assertActorCanDelegatePermissions(
    actorUserId: string,
    requestedPermissions: readonly PermissionKey[],
  ): Promise<void> {
    const actorEffective = await this.authz.getEffectivePermissions(
      actorUserId,
      "global",
    );
    const actorPerms = new Set(actorEffective.permissions);
    const disallowed = requestedPermissions.filter((p) => !actorPerms.has(p));
    if (disallowed.length > 0) {
      throw new IamError(
        `Escalação de privilégios negada: o ator não possui as permissões solicitadas (${disallowed.join(", ")}).`,
        "PRIVILEGE_ESCALATION_DENIED",
        403,
      );
    }
  }

  private assertPermissionDependencies(
    permissions: readonly PermissionKey[],
  ): void {
    const selected = new Set(permissions);
    for (const permission of PERMISSION_CATALOG) {
      if (!selected.has(permission.key)) continue;
      const missing = (permission.dependencies ?? []).filter(
        (dep) => !selected.has(dep),
      );
      if (missing.length > 0) {
        throw new IamError(
          `Permissões dependentes ausentes: ${missing.join(", ")}.`,
          "MISSING_PERMISSION_DEPENDENCIES",
          400,
        );
      }
    }
  }

  async createCustomRole(
    actor: RbacActorContext,
    input: CreateCustomRoleInput,
  ): Promise<RoleRecord> {
    await this.assertActorCanDelegatePermissions(
      actor.userId,
      input.permissions,
    );
    this.assertPermissionDependencies(input.permissions);

    try {
      const created = await this.rbacRepo.createCustomRole({
        slug: input.slug,
        displayName: input.displayName,
        description: input.description ?? null,
        scopeType: input.scopeType,
        permissions: input.permissions,
        grantedBy: actor.userId,
      });

      await this.identityRepo.appendAuditLog({
        actorUserId: actor.userId,
        actorRole: actor.role,
        action: "rbac.role.created",
        targetType: "role",
        targetId: created.id,
        workspaceId: "global",
        ipAddress: actor.ipAddress ?? null,
        metadata: {
          slug: created.slug,
          permissions: created.permissions,
        },
      });
      return created;
    } catch (err) {
      if (
        err instanceof Error &&
        err.message.startsWith("ROLE_ALREADY_EXISTS:")
      ) {
        throw new IamError(
          "Já existe uma role com este slug.",
          "ROLE_ALREADY_EXISTS",
          409,
        );
      }
      throw err;
    }
  }

  async updateCustomRole(
    actor: RbacActorContext,
    idOrSlug: string,
    input: UpdateCustomRoleInput,
  ): Promise<RoleRecord> {
    const existing = await this.getRole(idOrSlug);
    if (existing.isSystem) {
      throw new IamError(
        "Roles de sistema não podem ser modificadas estruturalmente.",
        "SYSTEM_ROLE_PROTECTED",
        403,
      );
    }
    if (
      input.expectedVersion !== undefined &&
      input.expectedVersion !== existing.version
    ) {
      throw new IamError(
        "A role foi alterada por outro administrador.",
        "ROLE_VERSION_CONFLICT",
        409,
      );
    }
    const updated = await this.rbacRepo.updateCustomRole(existing.id, input);
    if (!updated) {
      throw new IamError("Role não encontrada.", "ROLE_NOT_FOUND", 404);
    }
    this.authz.invalidateAll();
    await this.identityRepo.appendAuditLog({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: "rbac.role.updated",
      targetType: "role",
      targetId: updated.id,
      workspaceId: "global",
      ipAddress: actor.ipAddress ?? null,
      metadata: {
        slug: updated.slug,
        displayName: updated.displayName,
      },
    });
    return updated;
  }

  async deleteCustomRole(
    actor: RbacActorContext,
    idOrSlug: string,
  ): Promise<void> {
    const existing = await this.getRole(idOrSlug);
    if (existing.isSystem) {
      throw new IamError(
        "Roles de sistema não podem ser excluídas.",
        "SYSTEM_ROLE_PROTECTED",
        403,
      );
    }
    const assignedUsers = await this.rbacRepo.listRoleUsers(existing.id);
    if (assignedUsers.length > 0) {
      throw new IamError("A role está em uso.", "ROLE_IN_USE", 409);
    }
    const deleted = await this.rbacRepo.deleteCustomRole(existing.id);
    if (!deleted) {
      throw new IamError("Role não encontrada.", "ROLE_NOT_FOUND", 404);
    }
    for (const u of assignedUsers) {
      this.authz.invalidateUser(u.userId);
    }
    await this.identityRepo.appendAuditLog({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: "rbac.role.deleted",
      targetType: "role",
      targetId: existing.id,
      workspaceId: "global",
      ipAddress: actor.ipAddress ?? null,
      metadata: {
        slug: existing.slug,
        affectedUsers: assignedUsers.length,
      },
    });
  }

  async setRolePermissions(
    actor: RbacActorContext,
    idOrSlug: string,
    input: SetRolePermissionsInput,
  ): Promise<RoleRecord> {
    const existing = await this.getRole(idOrSlug);

    if (
      input.expectedVersion !== undefined &&
      input.expectedVersion !== existing.version
    ) {
      throw new IamError(
        "A role foi alterada por outro administrador.",
        "ROLE_VERSION_CONFLICT",
        409,
      );
    }
    this.assertPermissionDependencies(input.permissions);

    if (existing.slug === "admin") {
      const missingEssential = ESSENTIAL_ADMIN_PERMISSIONS.filter(
        (p) => !input.permissions.includes(p),
      );
      if (missingEssential.length > 0) {
        throw new IamError(
          `A role ADMIN não pode perder permissões essenciais (${missingEssential.join(", ")}).`,
          "ADMIN_ESSENTIAL_PERMISSION_PROTECTED",
          403,
        );
      }
    }
    if (existing.isSystem) {
      throw new IamError(
        "Roles de sistema não podem ser modificadas.",
        "SYSTEM_ROLE_PROTECTED",
        403,
      );
    }

    await this.assertActorCanDelegatePermissions(
      actor.userId,
      input.permissions,
    );

    const updated = await this.rbacRepo.setRolePermissions(
      existing.id,
      input.permissions,
      actor.userId,
    );
    if (!updated) {
      throw new IamError("Role não encontrada.", "ROLE_NOT_FOUND", 404);
    }

    const assignedUsers = await this.rbacRepo.listRoleUsers(existing.id);
    for (const u of assignedUsers) {
      this.authz.invalidateUser(u.userId);
    }

    await this.identityRepo.appendAuditLog({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: "rbac.role.permissions_updated",
      targetType: "role",
      targetId: updated.id,
      workspaceId: "global",
      ipAddress: actor.ipAddress ?? null,
      metadata: {
        slug: updated.slug,
        previousPermissions: existing.permissions,
        newPermissions: updated.permissions,
      },
    });
    return updated;
  }

  async assignUserRole(
    actor: RbacActorContext,
    targetUserId: string,
    input: AssignUserRoleInput,
  ): Promise<EffectivePermissions> {
    if (actor.userId === targetUserId) {
      throw new IamError(
        "Autoelevação bloqueada: não é permitido alterar as próprias roles.",
        "SELF_ESCALATION_DENIED",
        403,
      );
    }
    const targetUser = await this.identityRepo.findUserById(targetUserId);
    if (!targetUser) throw new UserNotFoundError();

    const role = await this.getRole(input.roleId);
    if (role.status === "disabled") {
      throw new IamError(
        "Não é possível atribuir uma role desabilitada.",
        "ROLE_DISABLED",
        409,
      );
    }
    await this.assertActorCanDelegatePermissions(
      actor.userId,
      role.permissions,
    );

    await this.rbacRepo.assignUserRole(
      targetUserId,
      role.id,
      input.workspaceId,
      actor.userId,
    );
    this.authz.invalidateUser(targetUserId);

    await this.identityRepo.appendAuditLog({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: "rbac.user_role.assigned",
      targetType: "user",
      targetId: targetUserId,
      workspaceId: input.workspaceId,
      ipAddress: actor.ipAddress ?? null,
      metadata: {
        roleId: role.id,
        roleSlug: role.slug,
      },
    });

    return this.authz.getEffectivePermissions(targetUserId, input.workspaceId);
  }

  async removeUserRole(
    actor: RbacActorContext,
    targetUserId: string,
    roleIdOrSlug: string,
    workspaceId = "global",
  ): Promise<EffectivePermissions> {
    if (actor.userId === targetUserId) {
      throw new IamError(
        "Não é permitido remover as próprias roles.",
        "SELF_ROLE_MODIFICATION_DENIED",
        403,
      );
    }
    const targetUser = await this.identityRepo.findUserById(targetUserId);
    if (!targetUser) throw new UserNotFoundError();

    const role = await this.getRole(roleIdOrSlug);
    await this.rbacRepo.removeUserRole(targetUserId, role.id, workspaceId);
    this.authz.invalidateUser(targetUserId);

    await this.identityRepo.appendAuditLog({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: "rbac.user_role.removed",
      targetType: "user",
      targetId: targetUserId,
      workspaceId,
      ipAddress: actor.ipAddress ?? null,
      metadata: {
        roleId: role.id,
        roleSlug: role.slug,
      },
    });

    return this.authz.getEffectivePermissions(targetUserId, workspaceId);
  }

  async setUserRoles(
    actor: RbacActorContext,
    targetUserId: string,
    input: SetUserRolesInput,
  ): Promise<EffectivePermissions> {
    if (actor.userId === targetUserId) {
      throw new IamError(
        "Autoelevação bloqueada: não é permitido alterar as próprias roles.",
        "SELF_ESCALATION_DENIED",
        403,
      );
    }
    const targetUser = await this.identityRepo.findUserById(targetUserId);
    if (!targetUser) throw new UserNotFoundError();

    const resolvedRoles: RoleRecord[] = [];
    const requestedPerms = new Set<PermissionKey>();
    for (const idOrSlug of input.roleIds) {
      const role = await this.getRole(idOrSlug);
      resolvedRoles.push(role);
      if (role.status === "disabled") {
        throw new IamError(
          "Não é possível atribuir uma role desabilitada.",
          "ROLE_DISABLED",
          409,
        );
      }
      for (const p of role.permissions) {
        requestedPerms.add(p);
      }
    }

    await this.assertActorCanDelegatePermissions(
      actor.userId,
      Array.from(requestedPerms),
    );

    await this.rbacRepo.setUserRoles(
      targetUserId,
      resolvedRoles.map((r) => r.id),
      input.workspaceId,
      actor.userId,
    );
    this.authz.invalidateUser(targetUserId);

    await this.identityRepo.appendAuditLog({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: "rbac.user_roles.replaced",
      targetType: "user",
      targetId: targetUserId,
      workspaceId: input.workspaceId,
      ipAddress: actor.ipAddress ?? null,
      metadata: {
        roleSlugs: resolvedRoles.map((r) => r.slug),
      },
    });

    return this.authz.getEffectivePermissions(targetUserId, input.workspaceId);
  }

  async duplicateRole(
    actor: RbacActorContext,
    sourceIdOrSlug: string,
    input: DuplicateRoleInput,
  ): Promise<RoleRecord> {
    const source = await this.getRole(sourceIdOrSlug);
    await this.assertActorCanDelegatePermissions(
      actor.userId,
      source.permissions,
    );
    this.assertPermissionDependencies(source.permissions);
    return this.createCustomRole(actor, {
      slug: input.slug,
      displayName: input.displayName,
      description: input.description ?? source.description ?? undefined,
      scopeType: source.scopeType,
      permissions: source.permissions,
    });
  }
}
