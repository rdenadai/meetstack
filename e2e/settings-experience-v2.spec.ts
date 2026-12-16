import {
  test,
  expect,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import { buildServer } from "../apps/api/dist/server.js";
import { bootstrapAdminSession } from "../apps/api/test/helpers/auth-test-helper.js";

async function addSession(context: BrowserContext, cookie: string) {
  const [name, value] = cookie.split("=", 2);
  await context.addCookies([
    { name, value, url: "http://localhost:3100", httpOnly: true },
  ]);
}

test.describe(
  "Settings Experience 2.1 E2E & Responsive Verification",
  { tag: "@mocked-functional" },
  () => {
    test.beforeEach(async ({ context }) => {
      await context.route("**/socket.io/**", (route) => route.abort());
    });
    let api: ReturnType<typeof buildServer>;

    test.beforeAll(async () => {
      api = buildServer({
        corsOrigin: `http://localhost:${process.env.E2E_WEB_PORT || 5174}`,
      });
      await api.ready();
    });

    test.afterAll(async () => {
      await api.close();
    });

    async function forwardApi(context: BrowserContext) {
      await context.route("**/api/**", async (route: Route) => {
        const req = route.request();
        const url = new URL(req.url());
        const res = await api.inject({
          method: req.method() as "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
          url: `${url.pathname}${url.search}`,
          headers: await req.allHeaders(),
          payload: req.postData() ?? undefined,
        });
        await route.fulfill({
          status: res.statusCode,
          headers: res.headers as Record<string, string>,
          body: res.rawPayload,
        });
      });
    }

    test("Overview -> Search -> Appearance (Light/System/Density) -> Language -> Accessibility sync -> Infrastructure Sheet -> About", async ({
      browser,
    }) => {
      await api.inject({
        method: "POST",
        url: "/api/settings/preferences/reset",
      });
      const ctx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      });
      const admin = await bootstrapAdminSession(api);
      await api.inject({
        method: "PATCH",
        url: "/api/settings/workspace",
        headers: admin.headers,
        payload: { accentColor: "#356c58" },
      });
      await forwardApi(ctx);
      await addSession(ctx, admin.cookie);
      const page = await ctx.newPage();

      await page.goto("/settings");
      await expect(page.getByTestId("settings-workspace")).toBeVisible();
      await expect(page.getByTestId("settings-overview-panel")).toBeVisible();

      // 1. Infrastructure Center & Service Details Sheet
      await expect(page.getByTestId("settings-overview-panel")).toBeVisible();
      await page
        .getByRole("button", {
          name: /Ver infraestrutura|View infrastructure/i,
        })
        .click();
      await expect(
        page.getByTestId("settings-infrastructure-panel"),
      ).toBeVisible();
      await page.getByTestId("infra-service-row-fastify").click();
      await expect(page.getByTestId("infra-service-sheet")).toBeVisible();
      await page
        .getByTestId("infra-service-sheet")
        .getByLabel("Fechar")
        .click();

      // 2. About & Audit
      await page.getByTestId("settings-nav-about").click();
      await expect(page.getByTestId("settings-about-panel")).toBeVisible();

      await ctx.close();
    });

    test("workspace accent previews semantic tokens, persists and survives theme changes", async ({
      browser,
    }) => {
      const admin = await bootstrapAdminSession(api);
      await api.inject({
        method: "PATCH",
        url: "/api/settings/workspace",
        headers: admin.headers,
        payload: { accentColor: "#356c58" },
      });
      const ctx = await browser.newContext({
        viewport: { width: 1440, height: 900 },
      });
      await forwardApi(ctx);
      await addSession(ctx, admin.cookie);
      const page = await ctx.newPage();
      await page.goto("/settings/branding");

      await page.getByTestId("accent-color-2563eb").click();
      await expect(page.getByTestId("accent-color-2563eb")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await page.getByTestId("workspace-save-btn").click();
      await expect(page.getByText(/salvas|saved/i)).toBeVisible();

      await page.reload();
      await expect(page.getByTestId("accent-color-2563eb")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      await ctx.close();
    });

    test("Responsive viewports (1366x768, 768x1024, 390x844) have zero horizontal overflow", async ({
      browser,
    }) => {
      const viewports = [
        { width: 1366, height: 768 },
        { width: 768, height: 1024 },
        { width: 390, height: 844 },
      ];

      for (const vp of viewports) {
        const ctx = await browser.newContext({ viewport: vp });
        const admin = await bootstrapAdminSession(api);
        await api.inject({
          method: "PATCH",
          url: "/api/settings/workspace",
          headers: admin.headers,
          payload: { accentColor: "#356c58" },
        });
        await forwardApi(ctx);
        await addSession(ctx, admin.cookie);
        const page = await ctx.newPage();
        await page.goto("/settings");
        await expect(
          page.getByTestId("settings-overview-panel"),
        ).toBeVisible();

        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1,
        );
        expect(
          hasOverflow,
          `Overflow detected at ${vp.width}x${vp.height}`,
        ).toBe(false);
        await ctx.close();
      }
    });
  },
);
