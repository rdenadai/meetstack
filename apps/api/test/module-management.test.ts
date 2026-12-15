import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildServer } from "../src/server.js";
import {
  bootstrapAdminSession,
  createAndLoginRoleUser,
} from "./helpers/auth-test-helper.js";

describe("Module Management & Feature Flag API", () => {
  let app: FastifyInstance;
  let adminHeaders: Record<string, string>;
  let adminUserId: string;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(async () => {
    process.env.NODE_ENV = "test";
    app = buildServer();
    await app.ready();
    const admin = await bootstrapAdminSession(app);
    adminHeaders = admin.headers;
    adminUserId = admin.userId;
  });

  afterEach(async () => {
    await app.close();
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  });

  it("requires an authenticated IAM admin session and never trusts forged role headers", async () => {
    const roleOnly = await app.inject({
      method: "GET",
      url: "/api/admin/modules",
      headers: {
        "x-user-role": "admin",
        "x-user-id": "admin-1",
        "x-workspace-id": "default",
      },
    });
    expect(roleOnly.statusCode).toBe(401);
    expect(roleOnly.json()).toMatchObject({
      code: "UNAUTHORIZED",
      requestId: expect.any(String),
    });

    const authorized = await app.inject({
      method: "GET",
      url: "/api/admin/modules",
      headers: adminHeaders,
    });
    expect(authorized.statusCode).toBe(200);
  });

  it("blocks non-admin access to admin feature endpoints", async () => {
    const viewer = await createAndLoginRoleUser(
      app,
      {
        cookie: adminHeaders.cookie ?? "",
        csrfToken: adminHeaders["x-csrf-token"] ?? "",
        headers: adminHeaders,
        userId: adminUserId,
        email: "admin@meetstack.test",
        role: "admin",
      },
      {
        name: "Regular Viewer",
        email: "viewer-mm@meetstack.test",
        password: "ViewerPass#2026!",
        role: "viewer",
      },
    );
    const res = await app.inject({
      method: "GET",
      url: "/api/admin/modules",
      headers: viewer.headers,
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe("PERMISSION_DENIED");
  });

  it("sanitizes /api/me/capabilities and enforces CRM disablement, internal mode, workspace override, and rollback", async () => {
    // 1. Initially CRM is disabled by default (blocked by feature guard even for admin)
    const crmRes0 = await app.inject({
      method: "GET",
      url: "/api/crm/contacts",
      headers: adminHeaders,
    });
    expect(crmRes0.statusCode).toBe(403);

    // 1b. Enable CRM globally for isolated test
    const enableRes = await app.inject({
      method: "PATCH",
      url: "/api/admin/features/crm/configuration",
      headers: adminHeaders,
      payload: { availabilityMode: "ENABLED", reason: "Enable CRM test" },
    });
    expect(enableRes.statusCode).toBe(200);

    const crmRes1 = await app.inject({
      method: "GET",
      url: "/api/crm/contacts",
      headers: adminHeaders,
    });
    expect(crmRes1.statusCode).toBe(200);

    // 2. Disable CRM globally
    const disableRes = await app.inject({
      method: "PATCH",
      url: "/api/admin/features/crm/configuration",
      headers: adminHeaders,
      payload: { availabilityMode: "DISABLED", reason: "Disable CRM test" },
    });
    expect(disableRes.statusCode).toBe(200);

    // 3. CRM API is blocked when disabled
    const crmBlocked = await app.inject({
      method: "GET",
      url: "/api/crm/contacts",
      headers: adminHeaders,
    });
    expect(crmBlocked.statusCode).toBe(403);
    expect(crmBlocked.json().code).toBe("FEATURE_DISABLED");

    // 4. Capabilities reflect disabled CRM without leaking private admin fields
    const capsRes = await app.inject({
      method: "GET",
      url: "/api/me/capabilities",
    });
    expect(capsRes.statusCode).toBe(200);
    const caps = capsRes.json();
    expect(caps.features.crm.allowed).toBe(false);
    expect(JSON.stringify(caps)).not.toContain("internalTesters");

    // 5. Switch CRM to INTERNAL with adminUserId in allowlist
    const internalRes = await app.inject({
      method: "PATCH",
      url: "/api/admin/features/crm/configuration",
      headers: adminHeaders,
      payload: {
        availabilityMode: "INTERNAL",
        internalTesters: [adminUserId],
        reason: "Internal QA",
      },
    });
    expect(internalRes.statusCode).toBe(200);

    // Spoofed headers without session are rejected (401)
    const spoofRes = await app.inject({
      method: "GET",
      url: "/api/crm/contacts?internalTester=true",
      headers: { "x-user-id": adminUserId, "x-user-role": "admin" },
    });
    expect(spoofRes.statusCode).toBe(401);

    // Authorized internal tester with real IAM session succeeds
    const testerRes = await app.inject({
      method: "GET",
      url: "/api/crm/contacts",
      headers: adminHeaders,
    });
    expect(testerRes.statusCode).toBe(200);

    // 6. Only the server-bound workspace accepts overrides
    const foreign = await app.inject({
      method: "PATCH",
      url: "/api/admin/workspaces/acme/features/crm",
      headers: adminHeaders,
      payload: { availabilityMode: "ENABLED", reason: "Pilot acme" },
    });
    expect(foreign.statusCode).toBe(403);
    expect(foreign.json().code).toBe("WORKSPACE_FORBIDDEN");
    const wsRes = await app.inject({
      method: "PATCH",
      url: "/api/admin/workspaces/default/features/crm",
      headers: adminHeaders,
      payload: { availabilityMode: "ENABLED", reason: "Pilot default" },
    });
    expect(wsRes.statusCode).toBe(200);

    // 7. Rollback restores previous state
    const rollbackRes = await app.inject({
      method: "POST",
      url: "/api/admin/features/crm/rollback",
      headers: adminHeaders,
      payload: { reason: "Revert to previous" },
    });
    expect(rollbackRes.statusCode).toBe(200);
  });

  it("blocks disabling system-critical modules", async () => {
    const res = await app.inject({
      method: "PATCH",
      url: "/api/admin/features/settings/configuration",
      headers: adminHeaders,
      payload: { availabilityMode: "DISABLED" },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe("SYSTEM_CRITICAL_PROTECTED");
  });

  it("blocks quiz endpoints when parent live_engagement is disabled", async () => {
    await app.inject({
      method: "PATCH",
      url: "/api/admin/features/live_engagement/configuration",
      headers: adminHeaders,
      payload: { availabilityMode: "DISABLED" },
    });
    const quizRes = await app.inject({
      method: "GET",
      url: "/api/quizzes",
      headers: adminHeaders,
    });
    expect(quizRes.statusCode).toBe(403);
    expect(quizRes.json().code).toBe("FEATURE_PARENT_DISABLED");
    expect(quizRes.json().blockedByKey).toBe("live_engagement");
  });
});
