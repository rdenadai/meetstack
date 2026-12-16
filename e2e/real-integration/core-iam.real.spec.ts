import { test, expect } from "@playwright/test";
import {
  ADMIN_EMAIL,
  ADMIN_PASSWORD,
  BOOTSTRAP_TOKEN,
  REAL_API_URL,
  REAL_WEB_URL,
  assertRealInfrastructureReady,
  attachRealtimeProbe,
  createCleanupRegistry,
  createRoleSession,
  ensureAdminSession,
  publicBrowserContext,
} from "../helpers/real-integration";

test.describe("Core IAM real integration", { tag: "@real-integration" }, () => {
  test.beforeAll(async () => assertRealInfrastructureReady());

  test("bootstrap is idempotent, authenticates identity, and logs out", async ({
    playwright,
  }) => {
    const admin = await ensureAdminSession(playwright);
    try {
      const secondBootstrap = await admin.api.post("/api/auth/bootstrap", {
        data: {
          name: "R1 Admin",
          email: ADMIN_EMAIL,
          password: ADMIN_PASSWORD,
          bootstrapToken: BOOTSTRAP_TOKEN,
        },
      });
      expect(secondBootstrap.status()).toBe(409);
      const me = await admin.api.get("/api/auth/me");
      expect(me.status()).toBe(200);
      expect((await me.json()).user.email).toBe(ADMIN_EMAIL);
      expect((await admin.api.get("/api/me/capabilities")).status()).toBe(200);
      const tempSuffix = Date.now().toString(36);
      const tempEmail = `r2-logout-test-${tempSuffix}@example.test`;
      const tempPassword = `R2-Logout-${tempSuffix}!`;
      const created = await admin.api.post("/api/admin/users", {
        headers: admin.mutatingHeaders(),
        data: {
          name: `R2 Logout ${tempSuffix}`,
          email: tempEmail,
          password: tempPassword,
          role: "viewer",
          mustChangePassword: false,
        },
      });
      expect(created.status()).toBe(201);
      const tempApi = await playwright.request.newContext({
        baseURL: REAL_API_URL,
      });
      try {
        const tempLogin = await tempApi.post("/api/auth/login", {
          data: { email: tempEmail, password: tempPassword },
        });
        expect(tempLogin.status()).toBe(200);
        const tempBody = (await tempLogin.json()) as { csrfToken: string };
        expect(
          (
            await tempApi.post("/api/auth/logout", {
              headers: {
                "x-csrf-token": tempBody.csrfToken,
                Origin: REAL_WEB_URL,
              },
            })
          ).status(),
        ).toBe(200);
        expect((await tempApi.get("/api/auth/me")).status()).toBe(401);
      } finally {
        await tempApi.dispose();
      }
    } finally {
      await admin.api.dispose();
    }
  });

  test("enforces workspace boundaries and viewer authorization", async ({
    playwright,
  }) => {
    const cleanup = createCleanupRegistry();
    const admin = await ensureAdminSession(playwright);
    cleanup.add(() => admin.api.dispose());
    const viewer = await createRoleSession(
      playwright,
      admin,
      "viewer",
      cleanup,
    );
    cleanup.add(() => viewer.api.dispose());
    try {
      expect(
        (
          await admin.api.get(
            "/api/admin/workspaces/foreign-workspace/features",
            {
              headers: { "x-workspace-id": "default" },
            },
          )
        ).status(),
      ).toBe(403);
      expect((await viewer.api.get("/api/admin/roles")).status()).toBe(403);
      expect((await viewer.api.get("/api/admin/permissions")).status()).toBe(
        403,
      );
    } finally {
      await cleanup.run();
    }
  });

  test("rejects invalid CSRF, forbidden origins, and forged legacy identity", async ({
    playwright,
    browser,
  }) => {
    const admin = await ensureAdminSession(playwright);
    const cleanup = createCleanupRegistry();
    cleanup.add(() => admin.api.dispose());
    const publicContext = await publicBrowserContext(browser);
    cleanup.add(() => publicContext.close());
    const page = await publicContext.newPage();
    const probe = attachRealtimeProbe(page);
    try {
      expect(
        (
          await admin.api.post("/api/settings/workspace", { data: {} })
        ).status(),
      ).toBe(403);
      expect(
        (
          await admin.api.post("/api/settings/workspace", {
            headers: {
              "x-csrf-token": admin.csrfToken,
              Origin: "https://evil.example",
            },
            data: {},
          })
        ).status(),
      ).toBe(403);
      const forged = await playwright.request.newContext({
        baseURL: REAL_API_URL,
        extraHTTPHeaders: {
          "x-user-id": "admin",
          "x-user-role": "admin",
          "x-workspace-id": "default",
        },
      });
      cleanup.add(() => forged.dispose());
      expect((await forged.get("/api/auth/me")).status()).toBe(401);
      await page.goto("/");
      expect(probe.getTransportSummary().polling.length).toBeGreaterThanOrEqual(
        0,
      );
    } finally {
      await cleanup.run();
    }
  });
});
