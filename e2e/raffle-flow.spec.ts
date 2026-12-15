import { test, expect } from "@playwright/test";
import { engagementFixture } from "./helpers/engagement.js";

test.describe(
  "Live Raffle Interactive Flow",
  { tag: "@mocked-functional" },
  () => {
    test.describe.configure({ mode: "serial" });
    test.beforeEach(async ({ context }) => {
      await context.route("**/socket.io/**", (route) => route.abort());
    });
    const fixture = engagementFixture();
    let sessionCode: string;

    test.beforeAll(() => fixture.start());
    test.afterAll(() => fixture.close());

    test.beforeEach(async ({ page }) => {
      sessionCode = `E${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      let pendingDraw: {
        roundNumber: number;
        drawnAt: string;
        revealAt: string;
      } | null = null;
      // Mock API endpoints for deterministic E2E test
      await page.route("**/api/raffle/sessions", async (route) => {
        if (route.request().method() === "POST") {
          await route.fulfill({
            status: 201,
            contentType: "application/json",
            body: JSON.stringify({
              id: "11111111-1111-1111-1111-111111111111",
              code: sessionCode,
              hostToken:
                "mock-host-token-64-chars-abcdef1234567890abcdef1234567890abcdef1234567890",
            }),
          });
        } else {
          await route.continue();
        }
      });

      await page.route("**/api/sessions/*", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: "11111111-1111-1111-1111-111111111111",
            publicCode: sessionCode,
            toolId: "live-raffle",
            status: "active",
            createdAt: new Date().toISOString(),
          }),
        });
      });

      await page.route("**/api/raffle/*/public", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: "11111111-1111-1111-1111-111111111111",
            code: sessionCode,
            title: "Sorteio de Teste E2E",
            state: pendingDraw ? "drawing" : "registering",
            totalParticipants: 12,
            currentRound: pendingDraw ? 1 : 0,
            allowRepeatWinners: false,
            registrationsOpen: !pendingDraw,
            maxWinnersPerDraw: 1,
            pendingDraw,
          }),
        });
      });

      await page.route("**/api/raffle/*/history", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ rounds: [] }),
        });
      });

      await page.route("**/api/raffle/*/participants", async (route) => {
        if (route.request().method() === "POST") {
          const payload = route.request().postDataJSON();
          await route.fulfill({
            status: 201,
            contentType: "application/json",
            body: JSON.stringify({
              id: "22222222-2222-2222-2222-222222222222",
              name: payload.name || "Participante Teste",
              created: true,
              totalParticipants: 13,
            }),
          });
        } else {
          await route.continue();
        }
      });

      await page.route("**/api/raffle/*/registration", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            id: "11111111-1111-1111-1111-111111111111",
            code: sessionCode,
            title: "Sorteio de Teste E2E",
            state: "idle",
            totalParticipants: 12,
            currentRound: 0,
            allowRepeatWinners: false,
            registrationsOpen: false,
            maxWinnersPerDraw: 1,
            pendingDraw: null,
          }),
        });
      });

      await page.route("**/api/raffle/*/draw*", async (route) => {
        pendingDraw = {
          roundNumber: 1,
          drawnAt: new Date().toISOString(),
          revealAt: new Date(Date.now() + 5000).toISOString(),
        };
        await new Promise((resolve) => setTimeout(resolve, 500));
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ...pendingDraw,
            state: "drawing",
          }),
        });
      });
      await page.route(`**/api/raffle/${sessionCode}/draw`, async (route) => {
        pendingDraw = {
          roundNumber: 1,
          drawnAt: new Date().toISOString(),
          revealAt: new Date(Date.now() + 5000).toISOString(),
        };
        await new Promise((resolve) => setTimeout(resolve, 500));
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ...pendingDraw,
            state: "drawing",
          }),
        });
      });

      await page.route("**/api/raffle/*/reveal", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            roundNumber: 1,
            winners: [
              {
                id: "22222222-2222-2222-2222-222222222222",
                name: "Mariana Silva",
              },
            ],
          }),
        });
      });

      await page.route("**/api/raffle/*/result*", async (route) => {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            participantId: "22222222-2222-2222-2222-222222222222",
            hasWon: true,
            rounds: [
              {
                roundNumber: 1,
                won: true,
                revealedAt: new Date().toISOString(),
              },
            ],
          }),
        });
      });
    });

    test("should complete host session creation and display session code", async ({
      context,
      page,
    }) => {
      expect(sessionCode).toMatch(/^[A-Z0-9]{6}$/);
      await fixture.forward(context);
      await page.goto("/tools/live-raffle");
      await page
        .getByRole("button", { name: /Entrar na minha conta/i })
        .click();
      await fixture.login(page);
      // Clear localStorage to start fresh
      await page.evaluate(() => localStorage.clear());
      await page.reload();
      await page.getByRole("button", { name: /Live Control Room/i }).click();

      // Verify session code displayed prominently on Telão
      await expect(
        page.getByText(sessionCode, { exact: true }).first(),
      ).toBeVisible();
      await expect(
        page.locator("text=/Escaneie para participar|Participe pelo Celular/"),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Sortear" })).toBeVisible();
    });

    test("should allow participant registration via direct /session/:code link", async ({
      page,
    }) => {
      await page.goto(`/session/${sessionCode}`);

      // Verify participant view loaded
      await expect(page.locator(`input[value='${sessionCode}']`)).toBeVisible();

      // Fill participant registration
      await page.fill("input[placeholder*='Ana']", "Carlos Eduardo");
      await page.getByRole("button", { name: "Entrar no Sorteio" }).click();

      // Verify confirmation
      await expect(
        page.locator("text=/Você está participando|Inscrição Confirmada/"),
      ).toBeVisible();
      await expect(page.locator("text=Carlos Eduardo")).toBeVisible();
    });

    test("should render standalone stage view for projector on /stage/:code", async ({
      page,
    }) => {
      await page.goto(`/stage/${sessionCode}`);

      // Verify stage displays session code and title
      await expect(
        page.getByText(sessionCode, { exact: true }).first(),
      ).toBeVisible();
      await expect(
        page.locator("text=/Escaneie para participar|Participe pelo Celular/"),
      ).toBeVisible();
      await expect(
        page
          .locator("text=/inscrito|inscritos|Aguardando participantes/")
          .first(),
      ).toBeVisible();
    });

    test("should trigger draw countdown on telão", async ({
      context,
      page,
    }) => {
      await fixture.forward(context);
      await page.goto("/tools/live-raffle");
      await page
        .getByRole("button", { name: /Entrar na minha conta/i })
        .click();
      await fixture.login(page);

      // Set host session in localStorage
      await page.evaluate((code) => {
        localStorage.setItem(
          "meetstack_host_session",
          JSON.stringify({
            id: "11111111-1111-1111-1111-111111111111",
            code,
            hostToken: "mock-token",
          }),
        );
      }, sessionCode);
      await page.reload();

      // Verify session loaded
      await expect(
        page.getByText(sessionCode, { exact: true }).first(),
      ).toBeVisible();

      // Trigger Draw
      await page.getByRole("button", { name: "Sortear" }).click();

      // Verify drawing action / countdown triggered
      await expect(
        page
          .getByRole("button", { name: "Sorteando" })
          .or(page.getByText("Sorteio iniciado")),
      ).toBeVisible({ timeout: 10000 });
    });
  },
);
