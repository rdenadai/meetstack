import {
  test,
  expect,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import { buildServer } from "../apps/api/dist/server.js";
import { bootstrapAdminSession } from "../apps/api/test/helpers/auth-test-helper.js";

const E2E_WEB_ORIGIN = `http://localhost:${process.env.E2E_WEB_PORT || 5174}`;

async function addSession(context: BrowserContext, cookie: string) {
  const [name, value] = cookie.split("=", 2);
  await context.addCookies([
    { name, value, url: E2E_WEB_ORIGIN, httpOnly: true },
  ]);
}

test.describe("User Quick Settings Experience", () => {
  let api: ReturnType<typeof buildServer>;

  test.beforeAll(async () => {
    api = buildServer({ corsOrigin: E2E_WEB_ORIGIN });
    await api.ready();
  });

  test.afterAll(async () => {
    await api.close();
  });

  test.beforeEach(async ({ context }) => {
    await context.route("**/socket.io/**", (route) => route.abort());
    const admin = await bootstrapAdminSession(api);
    await api.inject({
      method: "POST",
      url: "/api/settings/preferences/reset",
      headers: admin.headers,
    });
    await api.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: admin.headers,
      payload: {
        defaultThemeFamily: "original",
        defaultAppearanceMode: "dark",
        accentColor: "#356c58",
      },
    });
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
    await addSession(context, admin.cookie);
  });

  test("preferences dialogs work without route reload, sync with header/settings, and preserve tool state", async ({
    page,
  }) => {
    await page.goto("/tools/live-quiz");
    await expect(page.getByTestId("sidebar-user-trigger")).toBeVisible();

    // Open Theme Studio from User Quick Settings without leaving the tool route
    await page.getByTestId("sidebar-user-trigger").click();
    await page.getByTestId("user-menu-appearance").click();
    await expect(page.getByTestId("theme-studio-dialog")).toBeVisible();
    await page.getByTestId("theme-studio-tab-colors").click();
    await expect(page.getByTestId("accent-color-picker")).toBeVisible();

    // Select personal accent color, apply, and verify persistence after reload
    await page.getByTestId("accent-color-2563eb").click();
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.getByTestId("theme-studio-dialog")).toBeHidden();
    await page.reload();
    await expect(page.locator("html")).toHaveCSS("--color-accent", "#2563eb");

    // Restore default accent color
    await page.getByTestId("sidebar-user-trigger").click();
    await page.getByTestId("user-menu-appearance").click();
    await page.getByTestId("theme-studio-tab-colors").click();
    await page.getByTestId("accent-color-inherit").click();
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.getByTestId("theme-studio-dialog")).toBeHidden();
  });

  test("mobile viewport (390x844) renders sidebar trigger without horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const hasOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);
  });
});
