import type {
  AuthSessionInfo,
  PublicUser,
  SystemRoleSlug,
  UserStatus,
} from "@meetstack/contracts";
import {
  AccountDisabledError,
  BootstrapAlreadyCompletedError,
  ForbiddenIamError,
  IamError,
  InvalidCredentialsError,
  LastAdminProtectionError,
  UnauthorizedSessionError,
  UserNotFoundError,
} from "./errors.js";
import {
  deriveUsernameBase,
  generateSecureToken,
  hashPassword,
  normalizeEmail,
  normalizeUsername,
  sha256Hex,
  timingSafeEqualString,
  verifyDummyPassword,
  verifyPassword,
} from "./password.js";
import type {
  AuthSessionRecord,
  IdentityRepository,
  UserRecord,
} from "./repository.js";

export interface PasswordResetMailer {
  sendPasswordResetEmail(input: {
    to: string;
    name: string;
    resetUrl: string;
    expiresInMinutes: number;
  }): Promise<void>;
}

export interface IdentityServiceOptions {
  bootstrapToken?: string;
  sessionIdleTtlMs?: number;
  sessionAbsoluteTtlMs?: number;
  resetTokenTtlMs?: number;
  now?: () => Date;
  mailer?: PasswordResetMailer;
  publicBaseUrl?: string;
}

export interface RequestMeta {
  ipAddress?: string | null;
  userAgent?: string | null;
  isLoopback?: boolean;
  isProxied?: boolean;
}

export interface AuthenticatedContext {
  user: PublicUser;
  session: AuthSessionRecord;
}

const DEFAULT_IDLE_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const DEFAULT_ABSOLUTE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7d
const DEFAULT_RESET_TTL_MS = 30 * 60 * 1000; // 30m

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
    status: user.status,
    avatarKey: user.avatarKey,
    mustChangePassword: user.mustChangePassword,
    passwordChangedAt: user.passwordChangedAt
      ? user.passwordChangedAt.toISOString()
      : null,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
  };
}

export function toSessionInfo(
  session: AuthSessionRecord,
  currentSessionId?: string,
): AuthSessionInfo {
  return {
    id: session.id,
    userId: session.userId,
    ipAddress: session.ipAddress,
    userAgent: session.userAgent,
    createdAt: session.createdAt.toISOString(),
    lastSeenAt: session.lastSeenAt.toISOString(),
    expiresAt: session.expiresAt.toISOString(),
    current: currentSessionId ? session.id === currentSessionId : undefined,
  };
}

export class IdentityService {
  private readonly idleTtlMs: number;
  private readonly absoluteTtlMs: number;
  private readonly resetTtlMs: number;
  private readonly nowFn: () => Date;

  constructor(
    private readonly repo: IdentityRepository,
    private readonly options: IdentityServiceOptions = {},
  ) {
    this.idleTtlMs = options.sessionIdleTtlMs ?? DEFAULT_IDLE_TTL_MS;
    this.absoluteTtlMs =
      options.sessionAbsoluteTtlMs ?? DEFAULT_ABSOLUTE_TTL_MS;
    this.resetTtlMs = options.resetTokenTtlMs ?? DEFAULT_RESET_TTL_MS;
    this.nowFn = options.now ?? (() => new Date());
  }

  getRepository(): IdentityRepository {
    return this.repo;
  }

  private now(): Date {
    return this.nowFn();
  }

  private computeSessionExpiry(createdAt: Date, from: Date): Date {
    const sliding = from.getTime() + this.idleTtlMs;
    const absolute = createdAt.getTime() + this.absoluteTtlMs;
    return new Date(Math.min(sliding, absolute));
  }

  private async issueSession(
    userId: string,
    meta: RequestMeta = {},
  ): Promise<{ rawToken: string; session: AuthSessionRecord }> {
    const rawToken = generateSecureToken(32);
    const tokenHash = sha256Hex(rawToken);
    const csrfSecret = generateSecureToken(32);
    const now = this.now();
    const expiresAt = this.computeSessionExpiry(now, now);
    const session = await this.repo.createSession({
      userId,
      tokenHash,
      csrfSecret,
      ipAddress: meta.ipAddress ?? null,
      userAgent: meta.userAgent ?? null,
      expiresAt,
    });
    return { rawToken, session };
  }

  // -------------------------------------------------------------------------
  // 1B.2.2 — First Administrator Bootstrap
  // -------------------------------------------------------------------------

  async getBootstrapStatus(): Promise<{
    needsBootstrap: boolean;
    requiresToken: boolean;
  }> {
    const state = await this.repo.getBootstrapState();
    return {
      needsBootstrap: !state.completed,
      requiresToken: Boolean(this.options.bootstrapToken?.trim()),
    };
  }

  private async resolveUniqueUsername(
    requestedUsername: string | undefined,
    fallbackSource: string,
  ): Promise<{ username: string; usernameNormalized: string }> {
    if (requestedUsername !== undefined) {
      const norm = normalizeUsername(requestedUsername);
      return { username: norm, usernameNormalized: norm };
    }
    const base = deriveUsernameBase(fallbackSource);
    let candidate = base;
    let suffix = 2;
    while (await this.repo.findUserByUsernameNormalized(candidate)) {
      const suffixStr = String(suffix);
      candidate = `${base.slice(0, 32 - suffixStr.length)}${suffixStr}`;
      suffix += 1;
    }
    return { username: candidate, usernameNormalized: candidate };
  }

  async checkUsernameAvailability(rawUsername: string): Promise<{
    available: boolean;
    normalized: string;
    suggestions: string[];
  }> {
    const normalized = deriveUsernameBase(rawUsername);
    const existing = await this.repo.findUserByUsernameNormalized(normalized);
    if (!existing) {
      return { available: true, normalized, suggestions: [] };
    }
    const suggestions: string[] = [];
    let suffix = 2;
    while (suggestions.length < 3 && suffix < 50) {
      const suffixStr = String(suffix);
      const candidate = `${normalized.slice(0, 32 - suffixStr.length)}${suffixStr}`;
      if (!(await this.repo.findUserByUsernameNormalized(candidate))) {
        suggestions.push(candidate);
      }
      suffix += 1;
    }
    return { available: false, normalized, suggestions };
  }

  async bootstrapFirstAdmin(
    input: {
      name: string;
      username?: string;
      email: string;
      password: string;
      bootstrapToken?: string;
    },
    meta: RequestMeta = {},
  ): Promise<{
    user: PublicUser;
    rawToken: string;
    session: AuthSessionRecord;
  }> {
    const state = await this.repo.getBootstrapState();
    if (state.completed) {
      throw new BootstrapAlreadyCompletedError();
    }

    const configuredToken = this.options.bootstrapToken?.trim();
    if (configuredToken) {
      if (
        !input.bootstrapToken ||
        !timingSafeEqualString(input.bootstrapToken.trim(), configuredToken)
      ) {
        await this.repo.appendAuditLog({
          actorRole: "anonymous",
          action: "bootstrap.denied_invalid_token",
          targetType: "system_bootstrap",
          ipAddress: meta.ipAddress ?? null,
        });
        throw new ForbiddenIamError("Token de bootstrap inválido ou ausente.");
      }
    } else if (meta.isProxied || meta.isLoopback === false) {
      await this.repo.appendAuditLog({
        actorRole: "anonymous",
        action: "bootstrap.denied_remote_without_token",
        targetType: "system_bootstrap",
        ipAddress: meta.ipAddress ?? null,
      });
      throw new ForbiddenIamError(
        "Bootstrap remoto requer MEETSTACK_BOOTSTRAP_TOKEN configurado.",
      );
    }

    let passwordHash: string;
    try {
      passwordHash = await hashPassword(input.password);
    } catch (err) {
      throw new IamError(
        err instanceof Error ? err.message : "Senha inválida",
        "WEAK_PASSWORD",
        400,
      );
    }

    const emailNormalized = normalizeEmail(input.email);
    const { username, usernameNormalized } = await this.resolveUniqueUsername(
      input.username,
      input.name || emailNormalized,
    );
    const created = await this.repo.completeBootstrapAtomic({
      name: input.name.trim(),
      username,
      usernameNormalized,
      email: input.email.trim(),
      emailNormalized,
      passwordHash,
    });

    const { rawToken, session } = await this.issueSession(created.id, meta);
    await this.repo.updateUser(created.id, { lastLoginAt: this.now() });
    await this.repo.appendAuditLog({
      actorUserId: created.id,
      actorRole: "admin",
      action: "bootstrap.completed",
      targetType: "user",
      targetId: created.id,
      ipAddress: meta.ipAddress ?? null,
    });

    const refreshed = (await this.repo.findUserById(created.id)) ?? created;
    return { user: toPublicUser(refreshed), rawToken, session };
  }

  // -------------------------------------------------------------------------
  // 1B.2.3 — Authentication & Sessions
  // -------------------------------------------------------------------------

  async login(
    input: { identifier?: string; email?: string; password: string },
    meta: RequestMeta = {},
  ): Promise<{
    user: PublicUser;
    rawToken: string;
    session: AuthSessionRecord;
  }> {
    const rawIdentifier = (input.identifier ?? input.email ?? "").trim();
    const user = await this.repo.findUserByIdentifier(rawIdentifier);

    if (!user) {
      await verifyDummyPassword(input.password);
      await this.repo.appendAuditLog({
        actorRole: "anonymous",
        action: "auth.login_failed",
        targetType: "user",
        ipAddress: meta.ipAddress ?? null,
        metadata: { reason: "invalid_credentials" },
      });
      throw new InvalidCredentialsError();
    }

    const valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid) {
      await this.repo.appendAuditLog({
        actorUserId: user.id,
        actorRole: user.role,
        action: "auth.login_failed",
        targetType: "user",
        targetId: user.id,
        ipAddress: meta.ipAddress ?? null,
        metadata: { reason: "invalid_credentials" },
      });
      throw new InvalidCredentialsError();
    }

    if (user.status !== "active") {
      await this.repo.appendAuditLog({
        actorUserId: user.id,
        actorRole: user.role,
        action: "auth.login_blocked_disabled",
        targetType: "user",
        targetId: user.id,
        ipAddress: meta.ipAddress ?? null,
        metadata: { status: user.status },
      });
      throw new AccountDisabledError();
    }

    // Always issue a fresh session token + CSRF secret on login (anti session-fixation)
    const { rawToken, session } = await this.issueSession(user.id, meta);
    const updated =
      (await this.repo.updateUser(user.id, { lastLoginAt: this.now() })) ??
      user;

    await this.repo.appendAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      action: "auth.login_succeeded",
      targetType: "auth_session",
      targetId: session.id,
      ipAddress: meta.ipAddress ?? null,
    });

    return { user: toPublicUser(updated), rawToken, session };
  }

  async authenticateSession(
    rawToken: string | undefined,
  ): Promise<AuthenticatedContext | null> {
    if (!rawToken || rawToken.length < 16) return null;
    const tokenHash = sha256Hex(rawToken);
    const session = await this.repo.findSessionByTokenHash(tokenHash);
    if (!session) return null;
    const now = this.now();
    if (session.revokedAt || session.expiresAt <= now) {
      return null;
    }

    const user = await this.repo.findUserById(session.userId);
    if (!user || user.status !== "active") {
      return null;
    }

    // Sliding expiration bounded by absolute session lifetime
    const nextExpiry = this.computeSessionExpiry(session.createdAt, now);
    if (now.getTime() - session.lastSeenAt.getTime() > 60_000) {
      await this.repo.touchSession(session.id, now, nextExpiry);
      session.lastSeenAt = now;
      session.expiresAt = nextExpiry;
    }

    return { user: toPublicUser(user), session };
  }

  async logout(
    session: AuthSessionRecord,
    actorRole: string,
    meta: RequestMeta = {},
  ): Promise<void> {
    await this.repo.revokeSession(session.id, "logout", this.now());
    await this.repo.appendAuditLog({
      actorUserId: session.userId,
      actorRole,
      action: "auth.logout",
      targetType: "auth_session",
      targetId: session.id,
      ipAddress: meta.ipAddress ?? null,
    });
  }

  async changePassword(
    auth: AuthenticatedContext,
    input: { currentPassword: string; newPassword: string },
    meta: RequestMeta = {},
  ): Promise<{ rawToken: string; session: AuthSessionRecord }> {
    const user = await this.repo.findUserById(auth.user.id);
    if (!user || user.status !== "active") {
      throw new UnauthorizedSessionError();
    }

    const valid = await verifyPassword(
      user.passwordHash,
      input.currentPassword,
    );
    if (!valid) {
      throw new InvalidCredentialsError();
    }

    let newHash: string;
    try {
      newHash = await hashPassword(input.newPassword);
    } catch (err) {
      throw new IamError(
        err instanceof Error ? err.message : "Senha inválida",
        "WEAK_PASSWORD",
        400,
      );
    }

    await this.repo.updateUser(user.id, {
      passwordHash: newHash,
      mustChangePassword: false,
      passwordChangedAt: this.now(),
    });
    // Revoke all existing sessions and rotate into a brand-new session
    await this.repo.revokeAllSessionsForUser(
      user.id,
      "password_changed",
      this.now(),
    );
    const { rawToken, session } = await this.issueSession(user.id, meta);

    await this.repo.appendAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      action: "auth.password_changed",
      targetType: "user",
      targetId: user.id,
      ipAddress: meta.ipAddress ?? null,
    });

    return { rawToken, session };
  }

  async listOwnSessions(
    auth: AuthenticatedContext,
  ): Promise<AuthSessionInfo[]> {
    const sessions = await this.repo.listActiveSessionsForUser(
      auth.user.id,
      this.now(),
    );
    return sessions.map((s) => toSessionInfo(s, auth.session.id));
  }

  async revokeOwnSession(
    auth: AuthenticatedContext,
    sessionId: string,
    meta: RequestMeta = {},
  ): Promise<boolean> {
    const active = await this.repo.listActiveSessionsForUser(
      auth.user.id,
      this.now(),
    );
    const target = active.find((s) => s.id === sessionId);
    if (!target) {
      throw new IamError("Sessão não encontrada.", "SESSION_NOT_FOUND", 404);
    }
    const revoked = await this.repo.revokeSession(
      target.id,
      "user_revoked",
      this.now(),
    );
    await this.repo.appendAuditLog({
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      action: "auth.session_revoked",
      targetType: "auth_session",
      targetId: target.id,
      ipAddress: meta.ipAddress ?? null,
    });
    return revoked;
  }

  async revokeAllOwnSessions(
    auth: AuthenticatedContext,
    keepCurrent = false,
    meta: RequestMeta = {},
  ): Promise<number> {
    const count = await this.repo.revokeAllSessionsForUser(
      auth.user.id,
      "user_revoked_all",
      this.now(),
      keepCurrent ? auth.session.id : undefined,
    );
    await this.repo.appendAuditLog({
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      action: "auth.sessions_revoked_all",
      targetType: "user",
      targetId: auth.user.id,
      ipAddress: meta.ipAddress ?? null,
      metadata: { revokedCount: count, keepCurrent },
    });
    return count;
  }

  async updateOwnProfile(
    auth: AuthenticatedContext,
    patch: { name?: string; avatarKey?: string | null },
    meta: RequestMeta = {},
  ): Promise<PublicUser> {
    const updated = await this.repo.updateUser(auth.user.id, {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.avatarKey !== undefined ? { avatarKey: patch.avatarKey } : {}),
    });
    if (!updated) throw new UserNotFoundError();
    await this.repo.appendAuditLog({
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      action: "account.profile_updated",
      targetType: "user",
      targetId: auth.user.id,
      ipAddress: meta.ipAddress ?? null,
    });
    return toPublicUser(updated);
  }

  // -------------------------------------------------------------------------
  // 1B.2.4 — User Management Backend (Admin-Only)
  // -------------------------------------------------------------------------

  async adminCreateUser(
    actor: { userId?: string | null; role: string },
    input: {
      name: string;
      username?: string;
      email: string;
      password: string;
      role: SystemRoleSlug;
      mustChangePassword?: boolean;
    },
    meta: RequestMeta = {},
  ): Promise<PublicUser> {
    let passwordHash: string;
    try {
      passwordHash = await hashPassword(input.password);
    } catch (err) {
      throw new IamError(
        err instanceof Error ? err.message : "Senha inválida",
        "WEAK_PASSWORD",
        400,
      );
    }

    const emailNormalized = normalizeEmail(input.email);
    const { username, usernameNormalized } = await this.resolveUniqueUsername(
      input.username,
      input.name || emailNormalized,
    );

    const created = await this.repo.createUser({
      name: input.name.trim(),
      username,
      usernameNormalized,
      email: input.email.trim(),
      emailNormalized,
      passwordHash,
      role: input.role,
      status: "active",
      mustChangePassword: input.mustChangePassword ?? true,
    });

    await this.repo.appendAuditLog({
      actorUserId: actor.userId ?? null,
      actorRole: actor.role,
      action: "admin.user_created",
      targetType: "user",
      targetId: created.id,
      ipAddress: meta.ipAddress ?? null,
      metadata: { role: created.role },
    });

    return toPublicUser(created);
  }

  async adminListUsers(): Promise<PublicUser[]> {
    const list = await this.repo.listUsers();
    return list.map(toPublicUser);
  }

  async adminGetUser(userId: string): Promise<PublicUser> {
    const user = await this.repo.findUserById(userId);
    if (!user) throw new UserNotFoundError();
    return toPublicUser(user);
  }

  async adminUpdateUser(
    actor: { userId?: string | null; role: string },
    userId: string,
    patch: {
      name?: string;
      username?: string;
      email?: string;
      role?: SystemRoleSlug;
      status?: UserStatus;
      mustChangePassword?: boolean;
    },
    meta: RequestMeta = {},
  ): Promise<PublicUser> {
    const existing = await this.repo.findUserById(userId);
    if (!existing) throw new UserNotFoundError();

    const wouldLoseAdmin =
      existing.role === "admin" &&
      existing.status === "active" &&
      ((patch.role && patch.role !== "admin") ||
        (patch.status && patch.status !== "active"));

    if (wouldLoseAdmin) {
      const activeAdmins = await this.repo.countActiveAdmins();
      if (activeAdmins <= 1) {
        throw new LastAdminProtectionError();
      }
    }

    const nextUsernameNorm =
      patch.username !== undefined
        ? normalizeUsername(patch.username)
        : undefined;
    const usernameChanged =
      nextUsernameNorm !== undefined &&
      nextUsernameNorm !== existing.usernameNormalized;
    const emailChanged =
      patch.email !== undefined &&
      normalizeEmail(patch.email) !== existing.emailNormalized;

    const updated = await this.repo.updateUser(userId, {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(nextUsernameNorm !== undefined
        ? { username: nextUsernameNorm, usernameNormalized: nextUsernameNorm }
        : {}),
      ...(patch.email !== undefined
        ? {
            email: patch.email.trim(),
            emailNormalized: normalizeEmail(patch.email),
          }
        : {}),
      ...(patch.role !== undefined ? { role: patch.role } : {}),
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.mustChangePassword !== undefined
        ? { mustChangePassword: patch.mustChangePassword }
        : {}),
    });
    if (!updated) throw new UserNotFoundError();

    // Immediately revoke all sessions if account was disabled/locked or identifier changed
    if (
      (patch.status && patch.status !== "active") ||
      usernameChanged ||
      emailChanged
    ) {
      await this.repo.revokeAllSessionsForUser(
        userId,
        patch.status && patch.status !== "active"
          ? `account_${patch.status}`
          : "identifier_changed",
        this.now(),
      );
    }

    await this.repo.appendAuditLog({
      actorUserId: actor.userId ?? null,
      actorRole: actor.role,
      action: "admin.user_updated",
      targetType: "user",
      targetId: userId,
      ipAddress: meta.ipAddress ?? null,
      metadata: {
        roleChanged: patch.role !== undefined,
        statusChanged: patch.status !== undefined,
      },
    });

    return toPublicUser(updated);
  }

  async adminDisableUser(
    actor: { userId?: string | null; role: string },
    userId: string,
    meta: RequestMeta = {},
  ): Promise<PublicUser> {
    return this.adminUpdateUser(actor, userId, { status: "disabled" }, meta);
  }

  async adminActivateUser(
    actor: { userId?: string | null; role: string },
    userId: string,
    meta: RequestMeta = {},
  ): Promise<PublicUser> {
    return this.adminUpdateUser(actor, userId, { status: "active" }, meta);
  }

  async adminRevokeUserSessions(
    actor: { userId?: string | null; role: string },
    userId: string,
    meta: RequestMeta = {},
  ): Promise<number> {
    const existing = await this.repo.findUserById(userId);
    if (!existing) throw new UserNotFoundError();
    const revokedCount = await this.repo.revokeAllSessionsForUser(
      userId,
      "admin_revoked",
      this.now(),
    );
    await this.repo.appendAuditLog({
      actorUserId: actor.userId ?? null,
      actorRole: actor.role,
      action: "admin.user_sessions_revoked",
      targetType: "user",
      targetId: userId,
      ipAddress: meta.ipAddress ?? null,
      metadata: { revokedCount },
    });
    return revokedCount;
  }

  async adminResetUserPassword(
    actor: { userId?: string | null; role: string },
    userId: string,
    input?: { newPassword?: string; mustChangePassword?: boolean },
    meta: RequestMeta = {},
  ): Promise<{
    ok: true;
    temporaryPassword?: string;
    resetToken?: string;
    expiresAt?: string;
    revokedSessions: number;
    mustChangePassword: boolean;
  }> {
    const existing = await this.repo.findUserById(userId);
    if (!existing) throw new UserNotFoundError();

    if (existing.role === "admin" && actor.role !== "admin") {
      throw new ForbiddenIamError(
        "Não é permitido redefinir a senha de uma conta com privilégios superiores.",
      );
    }

    const requireChange = input?.mustChangePassword ?? true;
    const hasCustomPassword = Boolean(input?.newPassword);
    const temporaryPassword = hasCustomPassword
      ? undefined
      : `Ms-${generateSecureToken(15)}`;
    const rawPassword = input?.newPassword ?? temporaryPassword!;

    let passwordHash: string;
    try {
      passwordHash = await hashPassword(rawPassword);
    } catch (err) {
      throw new IamError(
        err instanceof Error ? err.message : "Senha inválida",
        "WEAK_PASSWORD",
        400,
      );
    }

    await this.repo.updateUser(userId, {
      passwordHash,
      passwordChangedAt: this.now(),
      mustChangePassword: requireChange,
    });

    let resetToken: string | undefined;
    let expiresAt: Date | undefined;
    if (!hasCustomPassword) {
      resetToken = generateSecureToken(32);
      expiresAt = new Date(this.now().getTime() + this.resetTtlMs);
      await this.repo.createPasswordResetToken({
        userId,
        tokenHash: sha256Hex(resetToken),
        issuedBy: "admin_reset",
        expiresAt,
      });
    }

    const revokedSessions = await this.repo.revokeAllSessionsForUser(
      userId,
      "admin_password_reset",
      this.now(),
    );

    await this.repo.appendAuditLog({
      actorUserId: actor.userId ?? null,
      actorRole: actor.role,
      action: "admin.user_password_reset",
      targetType: "user",
      targetId: userId,
      ipAddress: meta.ipAddress ?? null,
      metadata: {
        revokedSessions,
        mustChangePassword: requireChange,
        customPassword: hasCustomPassword,
      },
    });

    return {
      ok: true,
      ...(temporaryPassword ? { temporaryPassword } : {}),
      ...(resetToken ? { resetToken } : {}),
      ...(expiresAt ? { expiresAt: expiresAt.toISOString() } : {}),
      revokedSessions,
      mustChangePassword: requireChange,
    };
  }

  // -------------------------------------------------------------------------
  // 1B.2.5 — Password Recovery (SMTP Mode + Local CLI Mode)
  // -------------------------------------------------------------------------

  async requestPasswordReset(
    email: string,
    meta: RequestMeta = {},
  ): Promise<{
    message: string;
    deliveryMode: "smtp" | "manual_admin";
  }> {
    const genericMessage =
      "Se o e-mail informado estiver cadastrado e ativo, as instruções de recuperação foram enviadas.";
    const emailNormalized = normalizeEmail(email);
    const user = await this.repo.findUserByEmailNormalized(emailNormalized);

    if (!this.options.mailer) {
      // Never disclose whether the email exists even when SMTP is not configured
      await verifyDummyPassword(emailNormalized);
      return {
        message: genericMessage,
        deliveryMode: "manual_admin",
      };
    }

    if (!user || user.status !== "active") {
      await verifyDummyPassword(emailNormalized);
      return {
        message: genericMessage,
        deliveryMode: "smtp",
      };
    }

    const rawToken = generateSecureToken(32);
    const expiresAt = new Date(this.now().getTime() + this.resetTtlMs);
    await this.repo.createPasswordResetToken({
      userId: user.id,
      tokenHash: sha256Hex(rawToken),
      issuedBy: "self_smtp",
      expiresAt,
    });

    // Build reset link strictly from trusted server-configured base URL, never from client Host/Origin headers
    const baseUrl = (
      this.options.publicBaseUrl || "http://localhost:3000"
    ).replace(/\/+$/, "");
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

    await this.options.mailer.sendPasswordResetEmail({
      to: user.email,
      name: user.name,
      resetUrl,
      expiresInMinutes: Math.round(this.resetTtlMs / 60_000),
    });

    await this.repo.appendAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      action: "auth.password_reset_requested",
      targetType: "user",
      targetId: user.id,
      ipAddress: meta.ipAddress ?? null,
    });

    return {
      message: genericMessage,
      deliveryMode: "smtp",
    };
  }

  async resetPasswordWithToken(
    input: { token: string; newPassword: string },
    meta: RequestMeta = {},
  ): Promise<{ userId: string }> {
    let newPasswordHash: string;
    try {
      newPasswordHash = await hashPassword(input.newPassword);
    } catch (err) {
      throw new IamError(
        err instanceof Error ? err.message : "Senha inválida",
        "WEAK_PASSWORD",
        400,
      );
    }

    const tokenHash = sha256Hex(input.token.trim());
    const result = await this.repo.consumePasswordResetTokenAtomic({
      tokenHash,
      newPasswordHash,
      now: this.now(),
    });

    await this.repo.appendAuditLog({
      actorUserId: result.userId,
      actorRole: "user",
      action: "auth.password_reset_completed",
      targetType: "password_reset_token",
      targetId: result.tokenId,
      ipAddress: meta.ipAddress ?? null,
    });

    return { userId: result.userId };
  }

  /**
   * Local CLI recovery procedure (no public HTTP endpoint).
   * Issues a single-use CLI reset token and revokes all active sessions for the target user.
   */
  async cliRecoverUser(email: string): Promise<{
    userId: string;
    resetToken: string;
    expiresAt: string;
    revokedSessions: number;
  }> {
    const user = await this.repo.findUserByEmailNormalized(
      normalizeEmail(email),
    );
    if (!user) throw new UserNotFoundError();

    const resetToken = generateSecureToken(32);
    const expiresAt = new Date(this.now().getTime() + this.resetTtlMs);
    await this.repo.createPasswordResetToken({
      userId: user.id,
      tokenHash: sha256Hex(resetToken),
      issuedBy: "cli_recovery",
      expiresAt,
    });

    const revokedSessions = await this.repo.revokeAllSessionsForUser(
      user.id,
      "cli_recovery",
      this.now(),
    );

    await this.repo.appendAuditLog({
      actorUserId: user.id,
      actorRole: "cli_local",
      action: "cli.admin_recovery_issued",
      targetType: "user",
      targetId: user.id,
      metadata: { revokedSessions },
    });

    return {
      userId: user.id,
      resetToken,
      expiresAt: expiresAt.toISOString(),
      revokedSessions,
    };
  }
}
