import {
  expect,
  test,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import { buildServer } from "../apps/api/dist/server.js";
import { bootstrapAdminSession } from "../apps/api/test/helpers/auth-test-helper.js";

async function addSession(context: BrowserContext, cookie: string) {
  const [name, value] = cookie.split("=", 2);
  await context.addCookies([
    {
      name,
      value,
      url: `http://localhost:${process.env.E2E_WEB_PORT || 5174}`,
      httpOnly: true,
    },
  ]);
}

test.describe.serial("Module Manager 3.0", () => {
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

  test.beforeEach(async ({ context }) => {
    await context.route("**/socket.io/**", (route) => route.abort());
    const admin = await bootstrapAdminSession(api);
    await api.inject({
      method: "PATCH",
      url: "/api/admin/features/crm/configuration",
      headers: admin.headers,
      payload: { availabilityMode: "ENABLED", reason: "E2E reset" },
    });
    await context.route("**/api/**", async (route: Route) => {
      const request = route.request();
      const url = new URL(request.url());
      const headers = {
        ...(await request.allHeaders()),
        "x-csrf-token": admin.csrfToken,
      };
      const response = await api.inject({
        method: request.method() as "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
        url: `${url.pathname}${url.search}`,
        headers,
        payload: request.postData() ?? undefined,
      });
      await route.fulfill({
        status: response.statusCode,
        headers: response.headers as Record<string, string>,
        body: response.rawPayload,
      });
    });
    await addSession(context, admin.cookie);
  });

  test("renders five tabs, supports deep links, and preserves back/forward", async ({
    page,
  }) => {
    await page.goto("/settings/modules?tab=overview");
    await expect(page.getByTestId("module-manager-view")).toBeVisible();
    for (const tab of [
      "overview",
      "live-engagement",
      "business",
      "platform",
      "system-core",
    ]) {
      await expect(page.getByTestId(`module-tab-${tab}`)).toBeVisible();
    }
    await page.getByTestId("module-tab-business").click();
    await expect(page).toHaveURL(/tab=business/);
    await page.getByTestId("module-tab-platform").click();
    await page.evaluate(() => window.history.back());
    await expect(page).toHaveURL(/tab=business/);
    await page.evaluate(() => window.history.forward());
    await expect(page).toHaveURL(/tab=platform/);
    await page.reload();
    await expect(page.getByTestId("module-tab-platform")).toHaveAttribute(
      "data-state",
      "active",
    );
  });

  test("supports hierarchical search and combinable domain filters", async ({
    page,
  }) => {
    await page.goto("/settings/modules?tab=live-engagement");
    await page.getByTestId("module-search-input").fill("quiz");
    await expect(page.getByTestId("module-row-quiz")).toBeVisible();
    await expect(page.getByTestId("module-row-interactions")).toBeVisible();
    await expect(page.getByTestId("module-row-quiz.analytics")).toBeVisible();
    await page.getByTestId("module-filter-kind").selectOption("operation");
    await page.getByTestId("module-filter-effective").selectOption("ENABLED");
    await expect(page.getByTestId("module-row-quiz.export")).toBeVisible();
    await page.getByTestId("module-clear-filters").click();
    await expect(page.getByTestId("module-search-input")).toHaveValue("");
  });

  test("starts collapsed and toggles a domain tree with the chevron", async ({
    page,
  }) => {
    await page.goto("/settings/modules?tab=live-engagement");
    const root = page.getByTestId("module-row-live_engagement");
    const chevron = root.locator("button[aria-expanded]");
    await expect(chevron).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByTestId("module-row-interactions")).toHaveCount(0);

    await chevron.click();
    await expect(chevron).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("module-row-interactions")).toBeVisible();

    await chevron.click();
    await expect(chevron).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByTestId("module-row-interactions")).toHaveCount(0);
  });

  test("jumps from overview and opens the five-tab configuration sheet", async ({
    page,
  }) => {
    await page.goto("/settings/modules?tab=overview");
    await page.getByTestId("module-domain-card-business").click();
    await expect(page.getByTestId("module-tab-business")).toHaveAttribute(
      "data-state",
      "active",
    );
    await page.getByTestId("module-details-crm").click();
    await expect(page.getByTestId("module-config-tab-overview")).toBeVisible();
    for (const tab of [
      "overview",
      "features",
      "dependencies",
      "access",
      "history",
    ]) {
      await expect(page.getByTestId(`module-config-tab-${tab}`)).toBeVisible();
    }
    await page.getByTestId("module-config-tab-access").click();
    await expect(
      page.getByTestId("module-manager-view").getByRole("button", {
        name: /Perfis e permissões|Roles and permissions/i,
      }),
    ).toBeVisible();
  });

  test("confirms availability changes and keeps protected system records locked", async ({
    page,
  }) => {
    await page.goto("/settings/modules?tab=business");
    await page
      .getByTestId("module-availability-crm")
      .selectOption("MAINTENANCE");
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await page
      .getByRole("button", { name: /Confirmar alteração|Confirm change/i })
      .click();
    await expect(page.getByTestId("module-availability-crm")).toHaveValue(
      "MAINTENANCE",
    );

    await page.goto("/settings/modules?tab=system-core");
    const protectedSelect = page.getByTestId("module-availability-settings");
    await expect(protectedSelect).toBeDisabled();
  });

  test("renders responsive layouts and an accessible forbidden state", async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const admin = await bootstrapAdminSession(api);
    await context.route("**/socket.io/**", (route) => route.abort());
    await context.route("**/api/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      if (url.pathname === "/api/admin/modules") {
        await route.fulfill({
          status: 403,
          contentType: "application/json",
          body: JSON.stringify({ requestId: "module-manager-e2e" }),
        });
        return;
      }
      const response = await api.inject({
        method: request.method() as "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
        url: `${url.pathname}${url.search}`,
        headers: {
          ...(await request.allHeaders()),
          "x-csrf-token": admin.csrfToken,
        },
        payload: request.postData() ?? undefined,
      });
      await route.fulfill({
        status: response.statusCode,
        headers: response.headers as Record<string, string>,
        body: response.rawPayload,
      });
    });
    await addSession(context, admin.cookie);
    const page = await context.newPage();
    await page.goto("/settings/modules");
    await expect(page.getByTestId("module-manager-error-403")).toBeVisible();
    await context.close();
  });
});
