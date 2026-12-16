import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import {
  InfrastructureReport,
  InfrastructureServiceItem,
  InfrastructureServiceState,
  SystemAbout,
  UpdateUserPreferencesInputSchema,
  UpdateWorkspaceSettingsInputSchema,
} from "@meetstack/contracts";
import {
  FeatureAccessService,
  SettingsService,
  type S3StorageAdapter,
  type IdentityRepository,
} from "@meetstack/core/server";
import type { CriticalRateLimiter } from "./critical-rate-limiter.js";
import { extractFeatureContext } from "./feature-guard.js";
import { requireAdmin } from "./admin-auth.js";
import apiPackage from "../package.json" with { type: "json" };

export interface SettingsRoutesOptions {
  settingsService: SettingsService;
  featureAccess: FeatureAccessService;
  dbHealthCheck?: () => Promise<boolean>;
  redisHealthCheck?: () => Promise<boolean>;
  storage?: S3StorageAdapter;
  limiter: CriticalRateLimiter;
  identityRepo?: IdentityRepository;
}

async function enforceDiagnosticRateLimit(
  request: FastifyRequest,
  reply: FastifyReply,
  limiter: CriticalRateLimiter,
): Promise<boolean> {
  const result = await limiter.consume(`diagnostics:${request.ip}`, 60, 60);
  if (result.allowed) return true;
  reply.header("Retry-After", result.retryAfterSeconds);
  await reply.code(429).send({
    code: "RATE_LIMITED",
    error: "Limite de consultas de diagnóstico excedido.",
    retryAfterSeconds: result.retryAfterSeconds,
  });
  return false;
}

export function registerSettingsRoutes(
  app: FastifyInstance,
  options: SettingsRoutesOptions,
): void {
  const {
    settingsService,
    featureAccess,
    dbHealthCheck,
    redisHealthCheck,
    storage,
    identityRepo,
  } = options;

  app.get("/api/settings/registry", async (request) => {
    const ctx = extractFeatureContext(request);
    const items = settingsService.registry.listForCaller({
      role: ctx.role,
      permissions: (
        request.auth as { permissions?: readonly string[] } | undefined
      )?.permissions,
      isFeatureAllowed: (key) => featureAccess.resolveAccess(key, ctx).allowed,
    });
    return { items };
  });

  app.get("/api/settings/preferences", async (request) => {
    const userId = request.auth?.userId ?? "default-user";
    return settingsService.getUserPreferences(userId);
  });

  app.patch("/api/settings/preferences", async (request, reply) => {
    const parsed = UpdateUserPreferencesInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "Invalid user preferences payload",
        details: parsed.error.flatten(),
      });
    }
    const userId = request.auth?.userId ?? "default-user";
    return reply
      .type("application/json")
      .send(settingsService.updateUserPreferences(userId, parsed.data));
  });

  app.post("/api/settings/preferences/reset", async (request) => {
    const userId = request.auth?.userId ?? "default-user";
    return settingsService.resetUserPreferences(userId);
  });

  app.get("/api/admin/users/:id/preferences", async (request, reply) => {
    if (!requireAdmin(request, reply)) return;
    const { id } = request.params as { id?: string };
    if (!id?.trim()) {
      return reply.code(400).send({ error: "Invalid user id" });
    }
    if (identityRepo) {
      const user = await identityRepo.findUserById(id);
      if (!user) {
        return reply.code(404).send({
          error: "Usuário não encontrado.",
          code: "USER_NOT_FOUND",
        });
      }
    }
    return settingsService.getUserPreferences(id);
  });

  app.patch("/api/admin/users/:id/preferences", async (request, reply) => {
    if (!requireAdmin(request, reply)) return;
    const { id } = request.params as { id?: string };
    if (!id?.trim()) {
      return reply.code(400).send({ error: "Invalid user id" });
    }
    const parsed = UpdateUserPreferencesInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "Invalid user preferences payload",
        details: parsed.error.flatten(),
      });
    }
    if (identityRepo) {
      const user = await identityRepo.findUserById(id);
      if (!user) {
        return reply.code(404).send({
          error: "Usuário não encontrado.",
          code: "USER_NOT_FOUND",
        });
      }
    }
    return reply
      .type("application/json")
      .send(settingsService.updateUserPreferences(id, parsed.data));
  });

  app.post("/api/admin/users/:id/preferences/reset", async (request, reply) => {
    if (!requireAdmin(request, reply)) return;
    const { id } = request.params as { id?: string };
    if (!id?.trim()) {
      return reply.code(400).send({ error: "Invalid user id" });
    }
    if (identityRepo) {
      const user = await identityRepo.findUserById(id);
      if (!user) {
        return reply.code(404).send({
          error: "Usuário não encontrado.",
          code: "USER_NOT_FOUND",
        });
      }
    }
    return settingsService.resetUserPreferences(id);
  });

  app.get("/api/settings/workspace", async (request) => {
    const workspaceId = request.auth?.workspaceId ?? "default";
    return settingsService.getWorkspaceSettings(workspaceId);
  });

  app.patch("/api/settings/workspace", async (request, reply) => {
    if (!requireAdmin(request, reply)) return;
    const parsed = UpdateWorkspaceSettingsInputSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "Invalid workspace settings payload",
        details: parsed.error.flatten(),
      });
    }
    const workspaceId = request.auth?.workspaceId ?? "default";
    const actorId = request.auth?.userId ?? "system";
    return reply.type("application/json").send(
      settingsService.updateWorkspaceSettings(workspaceId, parsed.data, {
        actorId,
        actorRole: request.auth?.role ?? "admin",
      }),
    );
  });

  app.get(
    "/api/settings/infrastructure",
    async (request, reply): Promise<InfrastructureReport | undefined> => {
      if (!(await enforceDiagnosticRateLimit(request, reply, options.limiter)))
        return undefined;
      const nowIso = new Date().toISOString();
      const services: InfrastructureServiceItem[] = [];

      // 1. Fastify API & Socket.IO
      services.push({
        key: "fastify",
        name: "Fastify API & WebSocket",
        category: "API & Realtime",
        status: "operational",
        mode: "active",
        latencyMs: 1,
        version: "5.x",
        lastCheckedAt: nowIso,
        critical: true,
        details: "HTTP REST e Socket.IO operando localmente.",
      });

      // 2. PostgreSQL
      const dbStart = performance.now();
      let dbStatus: InfrastructureServiceState = "operational";
      let dbMode = "in-memory";
      let dbDetails = "Operando com fallback em memória (Local-First).";
      if (dbHealthCheck) {
        const ok = await dbHealthCheck().catch(() => false);
        dbStatus = ok ? "operational" : "offline";
        dbMode = ok ? "connected" : "unavailable";
        dbDetails = ok
          ? "Conexão PostgreSQL verificada via health check."
          : "PostgreSQL configurado porém inacessível no momento.";
      }
      services.push({
        key: "postgresql",
        name: "PostgreSQL",
        category: "Banco de dados",
        status: dbStatus,
        mode: dbMode,
        latencyMs: Math.max(1, Math.round(performance.now() - dbStart)),
        version: dbHealthCheck ? "16" : null,
        lastCheckedAt: nowIso,
        critical: Boolean(dbHealthCheck),
        details: dbDetails,
      });

      // 3. Redis
      const redisStart = performance.now();
      let redisStatus: InfrastructureServiceState = "operational";
      let redisMode = "in-memory";
      let redisDetails = "Coordenação local em memória (sem Redis externo).";
      if (redisHealthCheck) {
        const ok = await redisHealthCheck().catch(() => false);
        redisStatus = ok ? "operational" : "degraded";
        redisMode = ok ? "connected" : "unavailable";
        redisDetails = ok
          ? "Redis Pub/Sub e cache operacionais."
          : "Redis indisponível; recursos em tempo real podem degradar.";
      }
      services.push({
        key: "redis",
        name: "Redis",
        category: "Cache e Pub/Sub",
        status: redisStatus,
        mode: redisMode,
        latencyMs: Math.max(1, Math.round(performance.now() - redisStart)),
        version: redisHealthCheck ? "7" : null,
        lastCheckedAt: nowIso,
        critical: false,
        details: redisDetails,
      });

      // 4. RustFS / Object Storage
      const storageStart = performance.now();
      let storageStatus: InfrastructureServiceState = "offline";
      let storageMode = "off";
      let storageDetails = "Armazenamento S3/RustFS desativado nesta execução.";
      if (storage) {
        const ok = await storage
          .ensureBucket()
          .then(() => true)
          .catch(() => false);
        storageStatus = ok ? "operational" : "degraded";
        storageMode = ok ? "connected" : "unavailable";
        storageDetails = ok
          ? "Bucket RustFS/S3 acessível e verificado."
          : "Storage configurado porém bucket inacessível.";
      }
      services.push({
        key: "rustfs",
        name: "RustFS Storage",
        category: "Armazenamento de objetos",
        status: storageStatus,
        mode: storageMode,
        latencyMs: Math.max(1, Math.round(performance.now() - storageStart)),
        version: storage ? "S3-compatible" : null,
        lastCheckedAt: nowIso,
        critical: false,
        details: storageDetails,
      });

      const tunnelConfigured = Boolean(process.env.CLOUDFLARE_TUNNEL_TOKEN);
      services.push({
        key: "cloudflare-tunnel",
        name: "Cloudflare Tunnel",
        category: "Rede e acesso",
        status: tunnelConfigured ? "unknown" : "disabled",
        mode: tunnelConfigured ? "configured" : "disabled",
        latencyMs: null,
        version: null,
        lastCheckedAt: nowIso,
        critical: false,
        details: tunnelConfigured
          ? "Token configurado; estado do túnel depende do runtime externo."
          : "Nenhum túnel Cloudflare configurado nesta execução.",
      });

      const hasOfflineCritical = services.some(
        (s) => s.critical && s.status === "offline",
      );
      const hasDegraded = services.some(
        (s) =>
          s.status === "degraded" ||
          (s.status === "offline" && s.mode === "unavailable"),
      );

      const overallStatus: InfrastructureServiceState = hasOfflineCritical
        ? "offline"
        : hasDegraded
          ? "degraded"
          : "operational";

      return {
        overallStatus,
        mode: "local-first",
        version: apiPackage.version,
        environment: featureAccess.getEnvironment(),
        uptime: process.uptime(),
        checkedAt: nowIso,
        localAutonomous: !hasOfflineCritical,
        services,
      };
    },
  );

  app.get(
    "/api/settings/about",
    async (request, reply): Promise<SystemAbout | undefined> => {
      if (!(await enforceDiagnosticRateLimit(request, reply, options.limiter)))
        return undefined;
      return {
        name: "MeetStack",
        version: apiPackage.version,
        environment: featureAccess.getEnvironment(),
        mode: "Local-First Event OS",
        uptime: process.uptime(),
        nodeVersion: process.version,
        architecture: process.arch,
        platform: process.platform,
        licenses: ["MIT (Workspace)", "Apache-2.0 / ISC / BSD (Dependencies)"],
      };
    },
  );

  app.get("/api/settings/audit", async (request, reply) => {
    if (!(await enforceDiagnosticRateLimit(request, reply, options.limiter)))
      return;
    if (!requireAdmin(request, reply)) return;
    const query = request.query as {
      category?: string;
      search?: string;
      limit?: string;
    };
    const limit = Math.min(
      200,
      Math.max(1, Number.parseInt(query.limit ?? "100", 10) || 100),
    );
    const category = query.category?.trim().toLowerCase();
    const search = query.search?.trim().toLowerCase();
    const featureEvents = featureAccess.getHistory().map((ev) => ({
      id: ev.id,
      timestamp: ev.timestamp,
      actorId: ev.actorId,
      actorRole: ev.actorRole,
      category: "modules",
      target: ev.featureKey,
      scope: `${ev.scopeType}:${ev.scopeId}`,
      action: ev.action,
      previousValue:
        (ev.previousState?.availabilityMode as string | undefined) ?? null,
      newValue:
        (ev.newState?.availabilityMode as string | undefined) ??
        (ev.newState?.removed ? "REMOVED" : null),
      reason: ev.reason,
      result: "success" as const,
    }));

    const iamEvents = identityRepo
      ? (await identityRepo.listAuditLogs(limit)).map((ev) => ({
          id: ev.id,
          timestamp: ev.createdAt.toISOString(),
          actorId: ev.actorUserId ?? null,
          actorRole: ev.actorRole,
          category: "iam",
          target: ev.targetId,
          scope: ev.workspaceId ?? "global",
          action: ev.action,
          previousValue: null,
          newValue: null,
          reason: null,
          result: "success" as const,
        }))
      : [];

    const settingEvents = settingsService.getAuditEntries().map((ev) => ({
      id: ev.id,
      timestamp: ev.timestamp,
      actorId: ev.actorId,
      actorRole: ev.actorRole,
      category: "workspace",
      target: ev.targetId,
      scope: ev.scope,
      action: ev.action,
      previousValue: null,
      newValue: ev.summary,
      reason: null,
      result: "success" as const,
    }));

    const rawEvents = [...featureEvents, ...settingEvents, ...iamEvents];
    const actorIds = Array.from(
      new Set(
        rawEvents
          .map((event) => event.actorId)
          .filter((actorId): actorId is string =>
            Boolean(actorId && actorId !== "system"),
          ),
      ),
    );
    const actorNames = new Map<string, string>();
    if (identityRepo) {
      await Promise.all(
        actorIds.map(async (actorId) => {
          try {
            const actor = await identityRepo.findUserById(actorId);
            actorNames.set(actorId, actor?.name?.trim() || "Usuário removido");
          } catch {
            actorNames.set(actorId, "Ator desconhecido");
          }
        }),
      );
    }

    const events = rawEvents
      .map((event) => ({
        ...event,
        actorName:
          !event.actorId || event.actorId === "system"
            ? "Sistema"
            : (actorNames.get(event.actorId) ?? "Ator desconhecido"),
      }))
      .filter((event) => !category || event.category === category)
      .filter(
        (event) =>
          !search ||
          `${event.actorName} ${event.actorId ?? ""} ${event.action} ${event.target}`
            .toLowerCase()
            .includes(search),
      )
      .sort(
        (a, b) =>
          new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
      )
      .slice(0, limit);

    return { events };
  });
}
