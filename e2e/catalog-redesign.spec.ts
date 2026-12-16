import { test, expect } from "@playwright/test";

const tools = [
  "Apresentações ao vivo",
  "Sorteios ao vivo",
  "Quiz ao vivo",
  "Nuvem de palavras",
  "Mascot Racer",
];

test.describe(
  "MeetStack Workspace discovery and responsive experience",
  { tag: "@local-application" },
  () => {
    test.beforeEach(async ({ page }) => {
      await page.goto("/");
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await expect(page.getByTestId("workspace-discovery")).toBeVisible();
    });

    test("Desktop: renders the discovery workspace and all registered tools", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1440, height: 900 });
      await expect(
        page.getByRole("heading", { name: "Bem-vindo ao MeetStack." }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Explore as ferramentas" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Acessar minha conta" }),
      ).toBeVisible();
      for (const tool of tools) {
        await expect(
          page
            .getByTestId("workspace-discovery")
            .getByRole("button", { name: new RegExp(tool) }),
        ).toBeVisible();
      }
      await expect(
        page.getByText("Open Source · Self-hosted · Local-First"),
      ).toBeVisible();
      await expect(page.locator("html")).toHaveClass(/dark/);
      await expect(
        page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).resolves.toBe(true);
    });

    test("Tablet and mobile: workspace remains usable without horizontal scroll", async ({
      page,
    }) => {
      for (const viewport of [
        { width: 768, height: 1024 },
        { width: 360, height: 740 },
      ]) {
        await page.setViewportSize(viewport);
        await page.reload();
        await expect(page.getByTestId("workspace-discovery")).toBeVisible();
        await expect(
          page.getByRole("heading", { name: "Bem-vindo ao MeetStack." }),
        ).toBeVisible();
        await expect(
          page.getByRole("button", { name: "Acessar minha conta" }),
        ).toBeVisible();
        await expect(
          page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth,
          ),
        ).resolves.toBe(true);
      }
    });

    test("theme toggle remains accessible and persists across reload", async ({
      page,
    }) => {
      await page.getByRole("button", { name: "Ativar tema claro" }).click();
      await expect(page.locator("html")).toHaveClass(/light/);
      await expect(
        page.getByRole("button", { name: "Ativar tema escuro" }),
      ).toBeVisible();
      await page.reload();
      await expect(page.locator("html")).toHaveClass(/light/);
    });

    test("discovery tool cards navigate to their modules", async ({ page }) => {
      await page
        .getByTestId("workspace-discovery")
        .getByRole("button", { name: /Apresentações ao vivo/ })
        .click();
      await expect(page).toHaveURL(/\/tools\/live-presentations$/);
      await expect(page.getByTestId("authentication-gate")).toBeVisible();
    });
  },
);
