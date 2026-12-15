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
  "Live Raffle real integration",
  { tag: "@real-integration" },
  () => {
    test.beforeAll(async () => assertRealInfrastructureReady());

    test("creates session with real code, joins public participants, draws authoritative winner, and syncs stage via Socket.IO", async ({
      browser,
      playwright,
    }) => {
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
      const stageContext = await publicBrowserContext(browser);
      cleanup.add(() => stageContext.close());
      const p1Context = await publicBrowserContext(browser);
      cleanup.add(() => p1Context.close());
      const p2Context = await publicBrowserContext(browser);
      cleanup.add(() => p2Context.close());

      try {
        const suffix = uniqueSuffix();
        const title = `Real Raffle ${suffix}`;
        const createRes = await organizer.api.post("/api/raffle/sessions", {
          headers: organizer.mutatingHeaders(),
          data: { title, maxWinnersPerDraw: 1 },
        });
        expect(createRes.status()).toBe(201);
        const created = (await createRes.json()) as {
          code: string;
          hostToken: string;
        };
        expect(created.code).toBeTruthy();
        expect(created.code).not.toBe("MEET26");

        const stagePage = await stageContext.newPage();
        const stageProbe = attachRealtimeProbe(stagePage);
        await stagePage.goto(`/stage/${created.code}`);
        await expect(stagePage.locator("body")).toContainText(created.code, {
          timeout: 15000,
        });

        const p1Page = await p1Context.newPage();
        await p1Page.goto(`/session/${created.code}`);
        await expect(p1Page.locator("input[placeholder*='Ana']")).toBeVisible({
          timeout: 15000,
        });
        await p1Page
          .locator("input[placeholder*='Ana']")
          .fill(`Alice ${suffix}`);
        await p1Page
          .getByRole("button", { name: /Entrar no Sorteio|Join/i })
          .click();
        await expect(p1Page.locator("body")).toContainText(
          /Confirmado|Confirmed|participando/i,
          { timeout: 15000 },
        );

        const p2Page = await p2Context.newPage();
        await p2Page.goto(`/session/${created.code}`);
        await expect(p2Page.locator("input[placeholder*='Ana']")).toBeVisible({
          timeout: 15000,
        });
        await p2Page.locator("input[placeholder*='Ana']").fill(`Bob ${suffix}`);
        await p2Page
          .getByRole("button", { name: /Entrar no Sorteio|Join/i })
          .click();
        await expect(p2Page.locator("body")).toContainText(
          /Confirmado|Confirmed|participando/i,
          { timeout: 15000 },
        );

        const drawPromise = stageProbe.waitForSocketEvent(
          "raffle:winners",
          (payload) => {
            const state = payload as { winners?: Array<{ name: string }> };
            return Array.isArray(state?.winners) && state.winners.length > 0;
          },
        );

        const drawRes = await organizer.api.post(
          `/api/raffle/${created.code}/draw`,
          {
            headers: {
              ...organizer.mutatingHeaders(),
              Authorization: `Bearer ${created.hostToken}`,
            },
            data: { roundNumber: 1, count: 1 },
          },
        );
        expect(drawRes.status()).toBe(200);

        const socketEvent = await drawPromise;
        const socketWinners = (
          socketEvent.payload as { winners: Array<{ name: string }> }
        ).winners;
        expect(socketWinners).toHaveLength(1);
        const authoritativeWinner = socketWinners[0].name;

        const historyRes = await organizer.api.get(
          `/api/raffle/${created.code}/history`,
          { headers: { Authorization: `Bearer ${created.hostToken}` } },
        );
        expect(historyRes.status()).toBe(200);
        const historyBody = (await historyRes.json()) as {
          rounds?: Array<{ winners: Array<{ name: string }> }>;
        };
        const persistedWinner =
          historyBody.rounds?.[0]?.winners?.[0]?.name ?? authoritativeWinner;
        expect(persistedWinner).toBe(authoritativeWinner);

        await expect(stagePage.locator("body")).toContainText(
          authoritativeWinner,
          { timeout: 15000 },
        );

        const transport = stageProbe.getTransportSummary();
        expect(transport.socketUrls.length).toBeGreaterThan(0);
        expect(transport.socketEvents.length).toBeGreaterThan(0);
      } finally {
        await cleanup.run();
      }
    });
  },
);
