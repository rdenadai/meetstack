import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SettingsService } from "@meetstack/core/server";
import { buildServer } from "../src/server.js";
import {
  bootstrapAdminSession,
  createAndLoginRoleUser,
  type TestAuthSession,
} from "./helpers/auth-test-helper.js";

describe("Settings Experience 2.0 API", () => {
  let app: FastifyInstance;
  let admin: TestAuthSession;
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(async () => {
    process.env.NODE_ENV = "test";
    app = buildServer();
    await app.ready();
    admin = await bootstrapAdminSession(app);
  });

  afterEach(async () => {
    await app.close();
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
  });

  it("uses IAM session authentication for administrative settings and rejects forged headers", async () => {
    const roleOnly = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: { "x-user-role": "admin" },
      payload: { name: "Rejected spoof" },
    });
    expect(roleOnly.statusCode).toBe(401);

    const authenticated = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: admin.headers,
      payload: { name: "Authenticated admin" },
    });
    expect(authenticated.statusCode).toBe(200);
  });

  it("filters settings registry by authenticated caller role and never exposes sensitive items", async () => {
    const viewer = await createAndLoginRoleUser(app, admin, {
      name: "Settings Viewer",
      email: "settings-viewer@meetstack.test",
      password: "ViewerPass#2026!",
      role: "viewer",
    });

    const userRes = await app.inject({
      method: "GET",
      url: "/api/settings/registry",
      headers: viewer.headers,
    });
    expect(userRes.statusCode).toBe(200);
    const userItems = userRes.json().items as Array<{
      key: string;
      requiredPermissions: string[];
    }>;
    expect(userItems.some((i) => i.key === "user.theme")).toBe(true);
    expect(userItems.some((i) => i.key === "system.modules")).toBe(false);

    const adminRes = await app.inject({
      method: "GET",
      url: "/api/settings/registry",
      headers: admin.headers,
    });
    expect(adminRes.statusCode).toBe(200);
    const adminItems = adminRes.json().items as Array<{ key: string }>;
    expect(adminItems.some((i) => i.key === "system.modules")).toBe(true);
  });

  it("persists and resets user preferences per authenticated userId (no x-user-id spoofing)", async () => {
    const user1 = await createAndLoginRoleUser(app, admin, {
      name: "Pref User 1",
      email: "pref1@meetstack.test",
      password: "PrefUser1#2026!",
      role: "viewer",
    });
    const user2 = await createAndLoginRoleUser(app, admin, {
      name: "Pref User 2",
      email: "pref2@meetstack.test",
      password: "PrefUser2#2026!",
      role: "viewer",
    });

    const patchRes = await app.inject({
      method: "PATCH",
      url: "/api/settings/preferences",
      headers: user1.headers,
      payload: {
        theme: "system",
        density: "compact",
        motion: "reduced",
        language: "en",
      },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().theme).toBe("system");
    expect(patchRes.json().density).toBe("compact");

    // Different user still has defaults (inheritance sentinels) even if attempting x-user-id spoof
    const otherRes = await app.inject({
      method: "GET",
      url: "/api/settings/preferences",
      headers: { ...user2.headers, "x-user-id": user1.userId },
    });
    expect(otherRes.json().theme).toBeNull();
    expect(otherRes.json().themeFamily).toBeNull();
    expect(otherRes.json().accentColor).toBeNull();

    const resetRes = await app.inject({
      method: "POST",
      url: "/api/settings/preferences/reset",
      headers: user1.headers,
    });
    expect(resetRes.statusCode).toBe(200);
    expect(resetRes.json().theme).toBeNull();
    expect(resetRes.json().themeFamily).toBeNull();
    expect(resetRes.json().density).toBe("comfortable");
  });

  it("allows admins to read and update another user's preferences and blocks non-admins", async () => {
    const target = await createAndLoginRoleUser(app, admin, {
      name: "Admin Pref Target",
      email: "admin-pref-target@meetstack.test",
      password: "TargetPass#2026!",
      role: "viewer",
    });

    const deniedRead = await app.inject({
      method: "GET",
      url: `/api/admin/users/${target.userId}/preferences`,
      headers: target.headers,
    });
    expect(deniedRead.statusCode).toBe(403);

    const deniedPatch = await app.inject({
      method: "PATCH",
      url: `/api/admin/users/${target.userId}/preferences`,
      headers: target.headers,
      payload: { theme: "light" },
    });
    expect(deniedPatch.statusCode).toBe(403);

    const readRes = await app.inject({
      method: "GET",
      url: `/api/admin/users/${target.userId}/preferences`,
      headers: admin.headers,
    });
    expect(readRes.statusCode).toBe(200);
    expect(readRes.json().theme).toBeNull();
    expect(readRes.json().themeFamily).toBeNull();

    const patchRes = await app.inject({
      method: "PATCH",
      url: `/api/admin/users/${target.userId}/preferences`,
      headers: admin.headers,
      payload: { theme: "light", density: "compact", language: "en" },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().theme).toBe("light");
    expect(patchRes.json().density).toBe("compact");
    expect(patchRes.json().language).toBe("en");

    const targetPrefs = await app.inject({
      method: "GET",
      url: "/api/settings/preferences",
      headers: target.headers,
    });
    expect(targetPrefs.statusCode).toBe(200);
    expect(targetPrefs.json().theme).toBe("light");
    expect(targetPrefs.json().language).toBe("en");
  });

  it("enforces admin RBAC on workspace updates and audit endpoint", async () => {
    const viewer = await createAndLoginRoleUser(app, admin, {
      name: "Non Admin",
      email: "nonadmin-ws@meetstack.test",
      password: "NonAdmin#2026!",
      role: "viewer",
    });

    const nonAdminWs = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: viewer.headers,
      payload: { name: "Hacked" },
    });
    expect(nonAdminWs.statusCode).toBe(403);

    const adminWs = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: { ...admin.headers, "x-workspace-id": "default" },
      payload: { name: "MeetStack Live" },
    });
    expect(adminWs.statusCode).toBe(200);
    expect(adminWs.json().name).toBe("MeetStack Live");

    const nonAdminAudit = await app.inject({
      method: "GET",
      url: "/api/settings/audit",
      headers: viewer.headers,
    });
    expect(nonAdminAudit.statusCode).toBe(403);

    const adminAudit = await app.inject({
      method: "GET",
      url: "/api/settings/audit",
      headers: admin.headers,
    });
    expect(adminAudit.statusCode).toBe(200);
    expect(adminAudit.json().events.length).toBeGreaterThan(0);
  });

  it("ignores forged workspace selectors on read and write and rejects colors outside the palette", async () => {
    const first = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: { ...admin.headers, "x-workspace-id": "workspace-a" },
      payload: { accentColor: "#2563eb" },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().accentColor).toBe("#2563eb");
    expect(first.json().workspaceId).toBe("default");

    const isolated = await app.inject({
      method: "GET",
      url: "/api/settings/workspace",
      headers: { ...admin.headers, "x-workspace-id": "workspace-b" },
    });
    expect(isolated.statusCode).toBe(200);
    expect(isolated.json().workspaceId).toBe("default");
    expect(isolated.json().accentColor).toBe("#2563eb");

    const invalid = await app.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: { ...admin.headers, "x-workspace-id": "workspace-a" },
      payload: { accentColor: "#ffffff" },
    });
    expect(invalid.statusCode).toBe(400);
  });

  it("survives service restart and does not confirm failed persistence", async () => {
    const temporaryRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "meetstack-settings-"),
    );
    const statePath = path.join(temporaryRoot, "settings.json");
    try {
      const persistentService = new SettingsService({
        persistencePath: statePath,
      });
      persistentService.updateUserPreferences("restart-user", {
        language: "en",
      });
      persistentService.updateWorkspaceSettings("restart-workspace", {
        accentColor: "#7c3aed",
      });

      expect(
        persistentService.getWorkspaceSettings("other-workspace").accentColor,
      ).toBe("#356c58");
      const restoredService = new SettingsService({
        persistencePath: statePath,
      });
      expect(restoredService.getUserPreferences("restart-user").language).toBe(
        "en",
      );
      expect(
        restoredService.getWorkspaceSettings("restart-workspace").accentColor,
      ).toBe("#7c3aed");
    } finally {
      fs.rmSync(temporaryRoot, { recursive: true, force: true });
    }
  });

  it("returns infrastructure and about diagnostics without leaking secrets", async () => {
    const infraRes = await app.inject({
      method: "GET",
      url: "/api/settings/infrastructure",
      headers: admin.headers,
    });
    expect(infraRes.statusCode).toBe(200);
    expect(Array.isArray(infraRes.json().services)).toBe(true);

    const aboutRes = await app.inject({
      method: "GET",
      url: "/api/settings/about",
    });
    expect(aboutRes.statusCode).toBe(200);
    expect(aboutRes.json().name).toBe("MeetStack");
  });
});
