import {
  test,
  expect,
  type BrowserContext,
  type Route,
} from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { buildServer } from "../apps/api/dist/server.js";
import { bootstrapAdminSession } from "../apps/api/test/helpers/auth-test-helper.js";

const WEB_ORIGIN = `http://localhost:${process.env.E2E_WEB_PORT || 5174}`;
const OUT_ROOT = path.resolve("docs/assets/appearance-3.0");

const VARIANTS = [
  ["original", "light"],
  ["original", "dark"],
  ["graphite", "light"],
  ["graphite", "dark"],
  ["slate", "light"],
  ["slate", "dark"],
  ["midnight", "light"],
  ["midnight", "dark"],
  ["stone", "light"],
  ["stone", "dark"],
  ["studio", "light"],
  ["studio", "dark"],
] as const;

const COMBOS = [
  { id: "original-sage", family: "original", mode: "dark", accent: "#356c58" },
  { id: "graphite-blue", family: "graphite", mode: "dark", accent: "#2563eb" },
  { id: "slate-emerald", family: "slate", mode: "light", accent: "#10b981" },
  { id: "midnight-cyan", family: "midnight", mode: "dark", accent: "#0891b2" },
  { id: "stone-amber", family: "stone", mode: "light", accent: "#d97706" },
  { id: "studio-neutral", family: "studio", mode: "light", accent: "#52525b" },
] as const;

test.describe.configure({ mode: "serial" });

test("capture Appearance 3.0 evidence screenshots", async ({ browser }) => {
  test.setTimeout(240_000);
  const api = buildServer({ corsOrigin: WEB_ORIGIN });
  await api.ready();
  const admin = await bootstrapAdminSession(api);
  const context: BrowserContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const [cookieName, cookieValue] = admin.cookie.split("=", 2);
  await context.addCookies([
    { name: cookieName, value: cookieValue, url: WEB_ORIGIN, httpOnly: true },
  ]);
  await context.route("**/socket.io/**", (route) => route.abort());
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

  fs.mkdirSync(path.join(OUT_ROOT, "variants"), { recursive: true });
  fs.mkdirSync(path.join(OUT_ROOT, "combos"), { recursive: true });

  const page = await context.newPage();

  async function setAppearance(family: string, mode: string, accent: string) {
    await api.inject({
      method: "PATCH",
      url: "/api/settings/workspace",
      headers: admin.headers,
      payload: { accentColor: accent },
    });
    const res = await api.inject({
      method: "PATCH",
      url: "/api/settings/preferences",
      headers: admin.headers,
      payload: {
        themeFamily: family,
        theme: mode,
        accentColor: accent,
        density: "comfortable",
      },
    });
    expect(res.statusCode).toBe(200);
  }

  async function settle() {
    await page.evaluate(
      () => (document as Document & { fonts: FontFaceSet }).fonts.ready,
    );
    await page.waitForTimeout(350);
  }

  for (const [family, variant] of VARIANTS) {
    await setAppearance(family, variant, "#356c58");
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByTestId("sidebar-user-trigger")).toBeVisible();
    await settle();
    await page.screenshot({
      path: path.join(OUT_ROOT, "variants", `${family}-${variant}.png`),
      animations: "disabled",
    });
  }

  for (const combo of COMBOS) {
    await setAppearance(combo.family, combo.mode, combo.accent);
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByTestId("sidebar-user-trigger")).toBeVisible();
    await settle();
    await page.screenshot({
      path: path.join(OUT_ROOT, "combos", `${combo.id}-workspace.png`),
      animations: "disabled",
    });

    await page.goto("/settings", { waitUntil: "networkidle" });
    await expect(page.getByTestId("settings-workspace")).toBeVisible();
    await settle();
    await page.screenshot({
      path: path.join(OUT_ROOT, "combos", `${combo.id}-admin.png`),
      animations: "disabled",
    });

    await page.goto("/docs", { waitUntil: "networkidle" });
    await expect(page.getByTestId("docs-sidebar")).toBeVisible();
    await settle();
    await page.screenshot({
      path: path.join(OUT_ROOT, "combos", `${combo.id}-docs.png`),
      animations: "disabled",
    });
  }

  // Theme Studio desktop evidence
  await setAppearance("graphite", "dark", "#2563eb");
  await page.goto("/tools/live-quiz", { waitUntil: "networkidle" });
  await page.getByTestId("sidebar-user-trigger").click();
  await page.getByTestId("user-menu-appearance").click();
  await expect(page.getByTestId("theme-studio-dialog")).toBeVisible();
  await page.getByTestId("theme-family-graphite").click();
  await settle();
  await page.screenshot({
    path: path.join(OUT_ROOT, "theme-studio-desktop.png"),
    animations: "disabled",
  });
  await page.getByTestId("theme-studio-cancel").click();

  // Theme Studio mobile evidence
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tools/live-quiz", { waitUntil: "networkidle" });
  const mobileMenu = page.getByRole("button", {
    name: /Abrir menu de navegação|Open navigation menu/i,
  });
  await mobileMenu.click();
  await page.getByTestId("sidebar-user-trigger").click();
  await page.getByTestId("user-menu-accent").click();
  await expect(page.getByTestId("theme-studio-dialog")).toBeVisible();
  await settle();
  await page.screenshot({
    path: path.join(OUT_ROOT, "theme-studio-mobile.png"),
    animations: "disabled",
  });

  await context.close();
  await api.close();
});
