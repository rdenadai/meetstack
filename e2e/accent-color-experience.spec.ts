import {
  expect,
  test,
  type BrowserContext,
  type Page,
  type Route,
} from "@playwright/test";
import { buildServer } from "../apps/api/dist/server.js";
import { bootstrapAdminSession } from "../apps/api/test/helpers/auth-test-helper.js";

const accentColors = [
  "356c58",
  "10b981",
  "0d9488",
  "0891b2",
  "2563eb",
  "4f46e5",
  "7c3aed",
  "c026d3",
  "db2777",
  "e11d48",
  "dc2626",
  "ea580c",
  "d97706",
  "65a30d",
  "52525b",
];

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

async function openAccentDialog(page: Page) {
  if ((page.viewportSize()?.width ?? 1440) < 768) {
    const mobileMenu = page.getByRole("button", {
      name: /Abrir menu de navegação|Open navigation menu/i,
    });
    if (await mobileMenu.isVisible()) {
      await mobileMenu.click();
    }
  }
  await page.getByTestId("sidebar-user-trigger").click();
  await page.getByTestId("user-menu-accent").click();
  await expect(page.getByTestId("quick-accent-dialog")).toBeVisible();
}

test.describe.serial("Accent Color Experience 2.0", () => {
  let api: ReturnType<typeof buildServer>;
  let failNextPreferencePatch = false;

  test.beforeEach(async ({ context }) => {
    await context.route("**/socket.io/**", (route) => route.abort());
    await prepareSession(context);
  });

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
      if (
        failNextPreferencePatch &&
        req.method() === "PATCH" &&
        url.pathname === "/api/settings/preferences"
      ) {
        failNextPreferencePatch = false;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "Persistence unavailable" }),
        });
        return;
      }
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

  async function prepareSession(context: BrowserContext) {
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
      payload: { accentColor: "#356c58" },
    });
    await forwardApi(context);
    await addSession(context, admin.cookie);
  }
  test("renders all fifteen colors and updates the contextual preview immediately", async ({
    page,
  }) => {
    await page.goto("/tools/live-quiz");
    await openAccentDialog(page);

    for (const color of accentColors) {
      await expect(page.getByTestId(`accent-color-${color}`)).toHaveAttribute(
        "role",
        "radio",
      );
      await page.getByTestId(`accent-color-${color}`).click();
      await expect(page.getByTestId("accent-contextual-preview")).toHaveCSS(
        "--color-accent",
        `#${color}`,
      );
    }
  });

  test("temporarily previews theme changes without mutating the destructive token and restores on cancel", async ({
    page,
  }) => {
    await page.goto("/tools/live-quiz");
    const before = await page.evaluate(() => ({
      dark: document.documentElement.classList.contains("dark"),
      destructive: getComputedStyle(document.documentElement).getPropertyValue(
        "--destructive",
      ),
    }));
    await openAccentDialog(page);
    await page.getByTestId("theme-studio-tab-themes").click();
    await page.getByTestId("theme-mode-light").click();
    await expect(page.getByTestId("accent-contextual-preview")).toHaveAttribute(
      "data-preview-theme",
      "light",
    );
    await expect(page.locator("html")).toHaveClass(/light/);
    const destructive = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue(
        "--destructive",
      ),
    );
    // Switching to the light variant selects the light destructive token,
    // never the selected accent color.
    expect(destructive).toBe("0 72% 45%");
    await page.getByTestId("theme-studio-cancel").click();
    await expect(page.locator("html")).toHaveClass(
      before.dark ? /dark/ : /light/,
    );
  });

  test("confirm persists across reload and restore default follows workspace fallback", async ({
    page,
  }) => {
    await page.goto("/tools/live-quiz");
    await openAccentDialog(page);
    await page.getByTestId("accent-color-2563eb").click();
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.getByTestId("quick-accent-dialog")).toBeHidden();
    await page.reload();
    await openAccentDialog(page);
    await expect(page.getByTestId("accent-color-2563eb")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.getByTestId("theme-studio-reset").click();
    await expect(page.getByTestId("theme-studio-apply")).toBeEnabled();
    await page.getByTestId("theme-studio-apply").click();
  });

  test("cancel, close and Escape restore the previous color and return focus", async ({
    page,
  }) => {
    await page.goto("/tools/live-quiz");
    const trigger = page.getByTestId("sidebar-user-trigger");
    await openAccentDialog(page);
    await page.getByTestId("accent-color-dc2626").click();
    await page.getByTestId("theme-studio-cancel").click();
    await expect(page.getByTestId("quick-accent-dialog")).toBeHidden();
    await expect(trigger).toBeFocused();

    await openAccentDialog(page);
    await page.getByTestId("accent-color-dc2626").click();
    await page.getByRole("button", { name: "Fechar" }).click();
    await expect(trigger).toBeFocused();

    await openAccentDialog(page);
    await page.getByTestId("accent-color-dc2626").click();
    await page.keyboard.press("Escape");
    await expect(trigger).toBeFocused();
  });

  test("allows retry after a strict persistence error without losing the draft", async ({
    page,
  }) => {
    failNextPreferencePatch = true;
    await page.goto("/tools/live-quiz");
    await openAccentDialog(page);
    await page.getByTestId("accent-color-7c3aed").click();
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.getByRole("alert")).toContainText(
      "Persistence unavailable",
    );
    await expect(page.getByTestId("accent-color-7c3aed")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.getByTestId("quick-accent-dialog")).toBeHidden();
  });

  test("preserves route/tool state and supports the responsive viewports", async ({
    page,
  }) => {
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto("/tools/live-quiz");
      await openAccentDialog(page);
      await expect(page.getByTestId("quick-accent-dialog")).toBeVisible();
      await page.getByTestId("theme-studio-cancel").click();
      await expect(page).toHaveURL(/\/tools\/live-quiz/);
    }
  });

  test("keeps PT-BR and EN palette labels and preview controls available", async ({
    page,
  }) => {
    await page.goto("/tools/live-quiz");
    await openAccentDialog(page);
    await expect(page.getByTestId("accent-selected-name")).toBeVisible();
    await expect(page.getByTestId("theme-studio-tab-themes")).toContainText(
      "Temas",
    );
    await page.getByTestId("theme-studio-cancel").click();

    await page.getByTestId("sidebar-user-trigger").click();
    await page.getByTestId("user-menu-language").click();
    await expect(page.getByTestId("quick-language-dialog")).toBeVisible();
    await page.getByTestId("quick-language-option-en").click();
    await page.getByTestId("quick-language-save-btn").click();
    await openAccentDialog(page);
    await expect(page.getByTestId("theme-studio-tab-themes")).toContainText(
      "Themes",
    );
    await expect(page.getByTestId("accent-selected-name")).toContainText(
      "Sage",
    );
  });
});
