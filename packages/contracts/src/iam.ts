import { z } from "zod";

export const UserStatusSchema = z.enum(["active", "disabled", "locked"]);
export type UserStatus = z.infer<typeof UserStatusSchema>;

export const SystemRoleSlugSchema = z.enum([
  "admin",
  "organizer",
  "host",
  "moderator",
  "viewer",
]);
export type SystemRoleSlug = z.infer<typeof SystemRoleSlugSchema>;

export const PasswordResetIssuerSchema = z.enum([
  "self_smtp",
  "admin_reset",
  "cli_recovery",
]);
export type PasswordResetIssuer = z.infer<typeof PasswordResetIssuerSchema>;

export const PublicUserSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(160),
  email: z.string().email(),
  role: SystemRoleSlugSchema,
  status: UserStatusSchema,
  avatarKey: z.string().nullable(),
  mustChangePassword: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  lastLoginAt: z.string().nullable(),
});
export type PublicUser = z.infer<typeof PublicUserSchema>;

export const AuthSessionInfoSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().uuid(),
  ipAddress: z.string().nullable(),
  userAgent: z.string().nullable(),
  createdAt: z.string(),
  lastSeenAt: z.string(),
  expiresAt: z.string(),
  current: z.boolean().optional(),
});
export type AuthSessionInfo = z.infer<typeof AuthSessionInfoSchema>;

export const PasswordPolicySchema = z
  .string()
  .min(12, "Password must be at least 12 characters")
  .max(128, "Password must be at most 128 characters");

export const BootstrapInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(254),
  password: PasswordPolicySchema,
  bootstrapToken: z.string().trim().min(1).optional(),
});
export type BootstrapInput = z.infer<typeof BootstrapInputSchema>;

export const LoginInputSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof LoginInputSchema>;

export const ChangePasswordInputSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: PasswordPolicySchema,
});
export type ChangePasswordInput = z.infer<typeof ChangePasswordInputSchema>;

export const UpdateProfileInputSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  avatarKey: z.string().trim().max(512).nullable().optional(),
});
export type UpdateProfileInput = z.infer<typeof UpdateProfileInputSchema>;

export const AdminCreateUserInputSchema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(254),
  password: PasswordPolicySchema,
  role: SystemRoleSlugSchema.default("viewer"),
  mustChangePassword: z.boolean().default(true),
});
export type AdminCreateUserInput = z.infer<typeof AdminCreateUserInputSchema>;

export const AdminUpdateUserInputSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  email: z.string().trim().email().max(254).optional(),
  role: SystemRoleSlugSchema.optional(),
  status: UserStatusSchema.optional(),
  mustChangePassword: z.boolean().optional(),
});
export type AdminUpdateUserInput = z.infer<typeof AdminUpdateUserInputSchema>;

export const ForgotPasswordInputSchema = z.object({
  email: z.string().trim().email().max(254),
});
export type ForgotPasswordInput = z.infer<typeof ForgotPasswordInputSchema>;

export const ResetPasswordInputSchema = z.object({
  token: z.string().trim().min(16).max(256),
  newPassword: PasswordPolicySchema,
});
export type ResetPasswordInput = z.infer<typeof ResetPasswordInputSchema>;

// ---------------------------------------------------------------------------
// MeetStack v0.2.x — Fase 1B.3: RBAC & Permissions Contracts
// ---------------------------------------------------------------------------

export const PERMISSION_KEYS = [
  "users.read",
  "users.manage",
  "roles.read",
  "roles.manage",
  "audit.read",
  "settings.manage",
  "modules.manage",
  "presentations.create",
  "presentations.read",
  "presentations.update",
  "presentations.delete",
  "presentations.operate",
  "presentations.moderate",
  "quiz.create",
  "quiz.manage",
  "quiz.operate",
  "wordcloud.manage",
  "wordcloud.moderate",
  "raffle.manage",
  "raffle.operate",
  "racer.manage",
  "racer.operate",
  "crm.manage",
  "results.export",
  "public.participate",
] as const;

export const toolPermissions = {
  presentations: "presentations.read",
  draws: "raffle.manage",
  mascot_racer: "racer.manage",
  quiz: "quiz.manage",
  word_cloud: "wordcloud.manage",
} as const satisfies Record<string, PermissionKey>;

export const PermissionKeySchema = z.enum(PERMISSION_KEYS);
export type PermissionKey = z.infer<typeof PermissionKeySchema>;

export const RoleScopeTypeSchema = z.enum(["global", "workspace", "session"]);
export type RoleScopeType = z.infer<typeof RoleScopeTypeSchema>;

export const PermissionDescriptorSchema = z.object({
  id: z.string().uuid(),
  key: PermissionKeySchema,
  module: z.string().min(1).max(80),
  description: z.string().max(300),
  isSystem: z.boolean(),
  createdAt: z.string(),
});
export type PermissionDescriptor = z.infer<typeof PermissionDescriptorSchema>;

export const RoleRecordSchema = z.object({
  id: z.string().uuid(),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9_-]*$/, "Role slug must be lowercase alphanumeric"),
  displayName: z.string().trim().min(2).max(120),
  description: z.string().max(400).nullable(),
  isSystem: z.boolean(),
  scopeType: RoleScopeTypeSchema,
  permissions: z.array(PermissionKeySchema),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type RoleRecord = z.infer<typeof RoleRecordSchema>;

export const CreateCustomRoleInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9][a-z0-9_-]*$/, "Role slug must be lowercase alphanumeric"),
  displayName: z.string().trim().min(2).max(120),
  description: z.string().trim().max(400).optional(),
  scopeType: RoleScopeTypeSchema.default("global"),
  permissions: z.array(PermissionKeySchema).default([]),
});
export type CreateCustomRoleInput = z.infer<typeof CreateCustomRoleInputSchema>;

export const UpdateCustomRoleInputSchema = z.object({
  displayName: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(400).nullable().optional(),
  scopeType: RoleScopeTypeSchema.optional(),
});
export type UpdateCustomRoleInput = z.infer<typeof UpdateCustomRoleInputSchema>;

export const SetRolePermissionsInputSchema = z.object({
  permissions: z.array(PermissionKeySchema),
});
export type SetRolePermissionsInput = z.infer<
  typeof SetRolePermissionsInputSchema
>;

export const AssignUserRoleInputSchema = z.object({
  roleId: z.string().min(1).max(64), // UUID or slug
  workspaceId: z.string().trim().min(1).max(120).default("global"),
});
export type AssignUserRoleInput = z.infer<typeof AssignUserRoleInputSchema>;

export const SetUserRolesInputSchema = z.object({
  roleIds: z.array(z.string().min(1).max(64)).min(1),
  workspaceId: z.string().trim().min(1).max(120).default("global"),
});
export type SetUserRolesInput = z.infer<typeof SetUserRolesInputSchema>;

export const EffectivePermissionsSchema = z.object({
  userId: z.string().uuid(),
  workspaceId: z.string(),
  roles: z.array(
    z.object({
      id: z.string().uuid(),
      slug: z.string(),
      displayName: z.string(),
      isSystem: z.boolean(),
      workspaceId: z.string(),
    }),
  ),
  permissions: z.array(PermissionKeySchema),
});
export type EffectivePermissions = z.infer<typeof EffectivePermissionsSchema>;

export const RouteAccessClassSchema = z.enum([
  "PUBLIC",
  "AUTHENTICATED",
  "PERMISSION_REQUIRED",
  "SESSION_SCOPED",
  "INTERNAL",
]);
export type RouteAccessClass = z.infer<typeof RouteAccessClassSchema>;
