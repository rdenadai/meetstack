import {
  expect,
  test,
  type BrowserContext,
  type Page,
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

async function openStudio(
  page: Page,
  menuItem: "appearance" | "accent" | "interface" = "appearance",
) {
  if ((page.viewportSize()?.width ?? 1440) < 768) {
    const mobileMenu = page.getByRole("button", {
      name: /Abrir menu de navegação|Open navigation menu/i,
    });
    if (await mobileMenu.isVisible()) {
      await mobileMenu.click();
    }
  }
  await page.getByTestId("sidebar-user-trigger").click();
  await page.getByTestId(`user-menu-${menuItem}`).click();
  await expect(page.getByTestId("theme-studio-dialog")).toBeVisible();
}

test.describe.serial("MeetStack Appearance 3.0 Theme Studio", () => {
  let api: ReturnType<typeof buildServer>;
  let failNextPreferencePatch = false;

  test.beforeAll(async () => {
    api = buildServer({ corsOrigin: E2E_WEB_ORIGIN });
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
      payload: {
        defaultThemeFamily: "original",
        defaultAppearanceMode: "dark",
        accentColor: "#356c58",
      },
    });
    await forwardApi(context);
    await addSession(context, admin.cookie);
  }

  test.beforeEach(async ({ context }) => {
    await context.route("**/socket.io/**", (route) => route.abort());
    await prepareSession(context);
  });

  test("shows six families and three modes, previews temporarily, and cancels without persisting", async ({
    page,
  }) => {
    await page.goto("/tools/live-quiz");
    await openStudio(page, "appearance");
    await expect(page.getByTestId("theme-studio-dialog")).toHaveAttribute(
      "data-active-tab",
      "themes",
    );
    for (const family of [
      "original",
      "graphite",
      "slate",
      "midnight",
      "stone",
      "studio",
    ]) {
      await expect(page.getByTestId(`theme-family-${family}`)).toHaveAttribute(
        "role",
        "radio",
      );
    }
    for (const mode of ["light", "dark", "system"]) {
      await expect(page.getByTestId(`theme-mode-${mode}`)).toHaveAttribute(
        "role",
        "radio",
      );
    }

    await page.getByTestId("theme-family-graphite").click();
    await page.getByTestId("theme-mode-light").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "graphite",
    );
    await expect(page.locator("html")).toHaveClass(/light/);
    await expect(page.getByTestId("theme-studio-preview")).toHaveAttribute(
      "data-preview-family",
      "graphite",
    );
    await expect(page.getByTestId("theme-studio-preview")).toHaveAttribute(
      "data-preview-theme",
      "light",
    );

    await page.getByTestId("theme-studio-cancel").click();
    await expect(page.getByTestId("theme-studio-dialog")).toBeHidden();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "original",
    );
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("persists family, mode, accent and density across reload and keeps header toggle within the family", async ({
    page,
  }) => {
    await page.goto("/tools/live-quiz");
    await openStudio(page, "appearance");
    await page.getByTestId("theme-family-slate").click();
    await page.getByTestId("theme-mode-light").click();

    await page.getByTestId("theme-studio-tab-colors").click();
    await page.getByTestId("accent-color-10b981").click();
    await expect(page.getByTestId("accent-contextual-preview")).toHaveCSS(
      "--color-accent",
      "#10b981",
    );
    await expect(page.locator("html")).toHaveCSS("--color-accent", "#10b981");

    await page.getByTestId("theme-studio-tab-interface").click();
    await page.getByTestId("density-option-compact").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-density",
      "compact",
    );
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.getByTestId("theme-studio-dialog")).toBeHidden();

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "slate",
    );
    await expect(page.locator("html")).toHaveClass(/light/);
    await expect(page.locator("html")).toHaveAttribute(
      "data-density",
      "compact",
    );
    await expect(page.locator("html")).toHaveCSS("--color-accent", "#10b981");

    // Theme control in the header toggles mode without losing the family.
    await page
      .getByRole("button", { name: /Ativar tema escuro|Ativar tema claro/ })
      .first()
      .click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "slate",
    );
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("supports contextual preview views, retries failed persistence, and resets overrides", async ({
    page,
  }) => {
    await page.goto("/tools/live-quiz");
    await openStudio(page, "appearance");
    await page.getByTestId("theme-family-midnight").click();
    await page.getByTestId("theme-preview-view-admin").click();
    await expect(page.getByTestId("theme-studio-preview")).toHaveAttribute(
      "data-preview-view",
      "admin",
    );
    await page.getByTestId("theme-preview-view-docs").click();
    await expect(page.getByTestId("theme-studio-preview")).toHaveAttribute(
      "data-preview-view",
      "docs",
    );
    await page.getByTestId("theme-preview-view-workspace").click();
    await expect(page.getByTestId("theme-studio-preview")).toHaveAttribute(
      "data-preview-view",
      "workspace",
    );

    failNextPreferencePatch = true;
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.getByTestId("theme-studio-error")).toContainText(
      "Persistence unavailable",
    );
    await expect(page.getByTestId("theme-studio-dialog")).toBeVisible();
    await expect(page.getByTestId("theme-studio-apply")).toBeEnabled();
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.getByTestId("theme-studio-dialog")).toBeHidden();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "midnight",
    );

    await openStudio(page, "appearance");
    await page.getByTestId("theme-studio-reset").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "original",
    );
    await expect(page.getByTestId("theme-studio-apply")).toBeEnabled();
    await page.getByTestId("theme-studio-cancel").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "midnight",
    );

    await openStudio(page, "appearance");
    await page.getByTestId("theme-family-stone").click();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("theme-studio-dialog")).toBeHidden();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "midnight",
    );
  });

  test("inherits workspace visual defaults only when the user has no personal override", async ({
    page,
    context,
  }) => {
    const admin = await bootstrapAdminSession(api);
    await api.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: admin.headers,
      payload: {
        defaultThemeFamily: "midnight",
        defaultAppearanceMode: "light",
        accentColor: "#0891b2",
      },
    });
    await context.unroute("**/api/**");
    await forwardApi(context);
    await addSession(context, admin.cookie);

    await page.goto("/tools/live-quiz");
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "midnight",
    );
    await expect(page.locator("html")).toHaveClass(/light/);
    await expect(page.locator("html")).toHaveCSS("--color-accent", "#0891b2");

    await openStudio(page, "appearance");
    await expect(
      page.getByTestId("theme-family-inheritance-status"),
    ).toBeVisible();
    await page.getByTestId("theme-family-graphite").click();
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "graphite",
    );

    // Admin changes defaults but explicit personal preferences remain.
    await api.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: admin.headers,
      payload: { defaultThemeFamily: "stone" },
    });
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "graphite",
    );

    // Restore default removes the personal override and inherits stone again.
    await openStudio(page, "appearance");
    await page.getByTestId("theme-studio-reset").click();
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.getByTestId("theme-studio-dialog")).toBeHidden();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "stone",
    );
  });

  test("system mode follows OS preference without changing family or accent", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/tools/live-quiz");
    await openStudio(page, "appearance");
    await page.getByTestId("theme-family-stone").click();
    await page.getByTestId("theme-mode-system").click();
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.getByTestId("theme-studio-dialog")).toBeHidden();
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "stone",
    );
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator("html")).toHaveCSS("--color-accent", "#356c58");

    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).toHaveClass(/light/);
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "stone",
    );
    await expect(page.locator("html")).toHaveCSS("--color-accent", "#356c58");
  });

  test("applies the same semantic tokens across Workspace, Admin Center and Documentation Portal", async ({
    page,
  }) => {
    await page.goto("/tools/live-quiz");
    await openStudio(page, "appearance");
    await page.getByTestId("theme-family-midnight").click();
    await page.getByTestId("theme-mode-dark").click();
    await page.getByTestId("theme-studio-tab-colors").click();
    await page.getByTestId("accent-color-0891b2").click();
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.getByTestId("theme-studio-dialog")).toBeHidden();

    for (const [target, readyTestId] of [
      ["/", "sidebar-user-trigger"],
      ["/settings", "settings-workspace"],
      ["/docs", "docs-sidebar"],
    ] as const) {
      await page.goto(target, { waitUntil: "networkidle" });
      await expect(page.getByTestId(readyTestId)).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute(
        "data-theme-family",
        "midnight",
      );
      await expect(page.locator("html")).toHaveClass(/dark/);
      const tokens = await page.evaluate(() => {
        const style = getComputedStyle(document.documentElement);
        return {
          background: style.getPropertyValue("--background").trim(),
          card: style.getPropertyValue("--card").trim(),
          sidebar: style.getPropertyValue("--sidebar").trim(),
          primary: style.getPropertyValue("--primary").trim(),
        };
      });
      expect(tokens).toEqual({
        background: "222 40% 7%",
        card: "222 34% 11%",
        sidebar: "222 38% 9%",
        primary: "188 86% 53%",
      });
    }
  });

  test("configures workspace visual defaults in Admin Center with local preview and persistence", async ({
    page,
  }) => {
    await page.goto("/settings/branding", { waitUntil: "networkidle" });
    await expect(
      page.getByTestId("settings-workspace-branding-panel"),
    ).toBeVisible();
    await page.getByTestId("workspace-theme-family-midnight").click();
    await page.getByTestId("workspace-theme-mode-light").click();
    await page.getByTestId("accent-color-0891b2").click();
    const preview = page.getByTestId("theme-studio-preview");
    await expect(preview).toHaveAttribute("data-preview-family", "midnight");
    await expect(preview).toHaveAttribute("data-preview-theme", "light");
    await page.getByTestId("workspace-branding-save-btn").click();
    await expect(
      page.getByText(
        /Configurações do workspace salvas|Workspace settings saved/i,
      ),
    ).toBeVisible();

    await page.reload({ waitUntil: "networkidle" });
    await expect(
      page.getByTestId("workspace-theme-family-midnight"),
    ).toHaveAttribute("aria-checked", "true");
    await expect(
      page.getByTestId("workspace-theme-mode-light"),
    ).toHaveAttribute("aria-checked", "true");
  });

  test("keeps public stage interfaces isolated from personal appearance", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "meetstack_user_prefs",
        JSON.stringify({
          themeFamily: "studio",
          theme: "light",
          accentColor: "#dc2626",
          density: "spacious",
        }),
      );
    });
    await page.goto("/stage/ABC123");
    await expect(page.locator("html")).toHaveAttribute(
      "data-interface-scope",
      "public",
    );
    await expect(page.locator("html")).toHaveAttribute(
      "data-theme-family",
      "original",
    );
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator("html")).not.toHaveCSS(
      "--color-accent",
      "#dc2626",
    );
  });

  test("keeps the unified studio responsive without horizontal overflow", async ({
    page,
  }) => {
    for (const viewport of [
      { width: 1920, height: 1080 },
      { width: 1440, height: 900 },
      { width: 1366, height: 768 },
      { width: 1024, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto("/tools/live-quiz");
      await openStudio(page, "appearance");
      await expect(page.getByTestId("theme-studio-dialog")).toBeVisible();
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      );
      expect(overflow).toBe(false);
      await expect(page.getByTestId("theme-studio-apply")).toBeVisible();
      await page.getByTestId("theme-studio-cancel").click();
      await expect(page).toHaveURL(/\/tools\/live-quiz/);
    }
  });
});
