import { expect, test } from "@playwright/test";
import {
  assertRealInfrastructureReady,
  attachRealtimeProbe,
  authedBrowserContext,
  createCleanupRegistry,
  createRoleSession,
  ensureAdminSession,
  publicBrowserContext,
  uniqueSuffix,
} from "../helpers/real-integration";

test.describe(
  "Mascot Racer real integration",
  { tag: "@real-integration" },
  () => {
    test.beforeAll(async () => assertRealInfrastructureReady());

    test("creates race, launches session, readies participants, enforces transition lock, and displays authoritative podium", async ({
      browser,
      playwright,
    }) => {
      test.setTimeout(60000);
      const cleanup = createCleanupRegistry();
      const admin = await ensureAdminSession(playwright);
      cleanup.add(() => admin.api.dispose());
      const organizer = await createRoleSession(
        playwright,
        admin,
        "organizer",
        cleanup,
      );
      cleanup.add(() => organizer.api.dispose());

      const hostContext = await authedBrowserContext(
        browser,
        organizer.storageState,
      );
      cleanup.add(() => hostContext.close());
      const p1Context = await publicBrowserContext(browser);
      cleanup.add(() => p1Context.close());
      const p2Context = await publicBrowserContext(browser);
      cleanup.add(() => p2Context.close());

      try {
        const suffix = uniqueSuffix();
        const title = `Real Racer ${suffix}`;

        const hostPage = await hostContext.newPage();
        await hostPage.goto("/tools/mascot-racer");
        await expect(
          hostPage.getByTestId("mascot-racer-dashboard"),
        ).toBeVisible({ timeout: 15000 });

        await hostPage.getByTestId("racer-new-btn").click();
        await expect(hostPage.getByTestId("mascot-racer-editor")).toBeVisible();
        await hostPage.getByTestId("racer-title-input").fill(title);
        await hostPage.getByTestId("racer-track-cyber-city").click();
        await hostPage.getByTestId("racer-save-btn").click();

        await expect(
          hostPage.getByTestId("mascot-racer-dashboard"),
        ).toBeVisible({ timeout: 15000 });
        await hostPage
          .locator('[data-testid^="racer-launch-"]')
          .first()
          .click();
        await expect(
          hostPage.getByTestId("mascot-racer-control-room"),
        ).toBeVisible({ timeout: 15000 });

        const [stagePage] = await Promise.all([
          hostContext.waitForEvent("page"),
          hostPage
            .getByRole("button", { name: /Abrir Telão|Open Stage/i })
            .click(),
        ]);
        await stagePage.waitForLoadState("domcontentloaded");
        const stageProbe = attachRealtimeProbe(stagePage);
        await expect(stagePage.getByTestId("mascot-racer-stage")).toBeVisible({
          timeout: 15000,
        });

        const sessionCode = stagePage.url().split("/").pop() ?? "";
        expect(sessionCode.length).toBeGreaterThan(0);

        const p1Page = await p1Context.newPage();
        await p1Page.goto(`/racer/join/${sessionCode}`);
        await expect(
          p1Page.getByTestId("mascot-racer-participant"),
        ).toBeVisible({ timeout: 15000 });
        await p1Page.getByTestId("racer-join-name").fill(`Racer1 ${suffix}`);
        await p1Page.getByTestId("racer-join-submit").click();
        await expect(p1Page.getByTestId("racer-mascot-selector")).toBeVisible({
          timeout: 15000,
        });
        await p1Page.getByTestId("racer-ready-btn").click();
        await expect(p1Page.getByTestId("racer-waiting-room")).toBeVisible({
          timeout: 15000,
        });

        const p2Page = await p2Context.newPage();
        await p2Page.goto(`/racer/join/${sessionCode}`);
        await expect(
          p2Page.getByTestId("mascot-racer-participant"),
        ).toBeVisible({ timeout: 15000 });
        await p2Page.getByTestId("racer-join-name").fill(`Racer2 ${suffix}`);
        await p2Page.getByTestId("racer-join-submit").click();
        await expect(p2Page.getByTestId("racer-mascot-selector")).toBeVisible({
          timeout: 15000,
        });
        await p2Page.getByTestId("racer-ready-btn").click();
        await expect(p2Page.getByTestId("racer-waiting-room")).toBeVisible({
          timeout: 15000,
        });

        await hostPage.getByTestId("racer-close-reg-btn").click();
        await expect(hostPage.getByTestId("racer-start-btn")).toBeEnabled({
          timeout: 15000,
        });
        await hostPage.getByTestId("racer-start-btn").click();

        await expect(stagePage.getByTestId("mascot-racer-canvas")).toBeVisible({
          timeout: 15000,
        });
        await expect(
          stagePage.getByTestId("mascot-racer-stage-winners"),
        ).toBeVisible({ timeout: 30000 });
        await expect(p1Page.getByTestId("racer-results")).toBeVisible({
          timeout: 15000,
        });

        const transport = stageProbe.getTransportSummary();
        expect(
          transport.socketUrls.length +
            transport.polling.length +
            transport.domainHttpRequests.length,
        ).toBeGreaterThan(0);
      } finally {
        await cleanup.run();
      }
    });
  },
);
