import { test, expect } from "@playwright/test";

test.describe(
  "MeetStack E2E Navigation & Workspace",
  { tag: "@local-application" },
  () => {
    test("should render the home workspace with registered tools", async ({
      page,
    }) => {
      await page.goto("/");

      // Verify brand and workspace discovery content
      await expect(
        page.getByRole("button", { name: "MeetStack" }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Bem-vindo ao MeetStack." }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Explore as ferramentas" }),
      ).toBeVisible();

      await expect(
        page.getByTestId("workspace-discovery").getByRole("button", {
          name: /Apresentações ao vivo/,
        }),
      ).toBeVisible();
      await expect(
        page.getByTestId("workspace-discovery").getByRole("button", {
          name: /Sorteios ao vivo/,
        }),
      ).toBeVisible();

      // Verify beta badge is not shown
      await expect(page.locator("text=Beta")).toHaveCount(0);
    });

    test("should expose the authenticated entry point and tool discovery actions", async ({
      page,
    }) => {
      await page.goto("/");
      await expect(
        page.getByRole("button", { name: "Acessar minha conta" }),
      ).toBeVisible();
      await expect(
        page
          .getByTestId("workspace-discovery")
          .getByRole("button", { name: /Quiz ao vivo/ }),
      ).toBeVisible();
      await expect(
        page
          .getByTestId("workspace-discovery")
          .getByRole("button", { name: /Nuvem de palavras/ }),
      ).toBeVisible();
    });

    test("should navigate to Live Presentations and switch tabs", async ({
      page,
    }) => {
      await page.goto("/");

      // Open Tools if needed and click Live Presentations
      const toolsButton = page.getByRole("button", {
        name: "Engajamento ao vivo",
      });
      if (await toolsButton.isVisible()) {
        const isExpanded = await toolsButton.getAttribute("aria-expanded");
        if (isExpanded === "false") {
          await toolsButton.click();
        }
      }
      await page.getByTestId("sidebar-nav-live-presentations").click();

      // Verify Live Presentations Shell is rendered
      await expect(page.getByTestId("authentication-gate")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Entrar na minha conta" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Voltar à visão geral" }),
      ).toBeVisible();
    });

    test("should navigate to Sorteio and verify telão view", async ({
      page,
    }) => {
      await page.goto("/");

      // Navigate via Sidebar (open Tools if collapsed)
      const toolsButton = page.getByRole("button", {
        name: "Engajamento ao vivo",
      });
      if (await toolsButton.isVisible()) {
        const isExpanded = await toolsButton.getAttribute("aria-expanded");
        if (isExpanded === "false") {
          await toolsButton.click();
        }
      }
      await page.getByTestId("sidebar-nav-live-raffle").click();

      // Protected module navigation must present the authentication gate.
      await expect(page.getByTestId("authentication-gate")).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Entrar na minha conta" }),
      ).toBeVisible();
    });

    test("should toggle between dark and light themes with accessible action labels", async ({
      page,
    }) => {
      await page.goto("/");

      // Starts in dark mode
      await expect(page.locator("html")).toHaveClass(/dark/);

      // Click toggle button (action describes switching to light theme)
      const themeButton = page.getByLabel(
        /Ativar tema claro|Mudar para tema claro/i,
      );
      await themeButton.click();

      // Expect light mode
      await expect(page.locator("html")).toHaveClass(/light/);

      // Toggle back to dark (action describes switching to dark theme)
      const lightThemeButton = page.getByLabel(
        /Ativar tema escuro|Mudar para tema escuro/i,
      );
      await lightThemeButton.click();
      await expect(page.locator("html")).toHaveClass(/dark/);
    });

    test("should navigate to Settings and display Infrastructure status and operation mode", async ({
      page,
    }) => {
      await page.goto("/");

      // Navigate to Settings
      const settingsButton = page.getByRole("button", {
        name: "Configurações",
      });
      await expect(settingsButton).toBeVisible();
      await settingsButton.click();

      // Verify the settings workspace and overview section
      await expect(
        page.getByRole("heading", { name: "Configurações" }),
      ).toBeVisible();
      await expect(page.getByTestId("settings-workspace")).toBeVisible();
      await expect(page.getByTestId("settings-overview-panel")).toBeVisible();

      // Infrastructure is a dedicated settings category in the current shell.
      await expect(
        page.getByRole("button", { name: "Ver infraestrutura" }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Ver infraestrutura" }).click();
      await expect(
        page.getByTestId("settings-infrastructure-panel"),
      ).toBeVisible();
      await expect(page.getByText("Local-First").first()).toBeVisible();
    });
  },
);
