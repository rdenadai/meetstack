import { expect, test } from "@playwright/test";
import {
  assertRealInfrastructureReady,
  attachRealtimeProbe,
  createCleanupRegistry,
  createRoleSession,
  ensureAdminSession,
  publicBrowserContext,
  uniqueSuffix,
} from "../helpers/real-integration";

test.describe(
  "Word Cloud real integration",
  { tag: "@real-integration" },
  () => {
    test.beforeAll(async () => assertRealInfrastructureReady());

    test("creates, publishes, opens session, aggregates deterministic participant entries, and finishes cleanly", async ({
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

      const stageContext = await publicBrowserContext(browser);
      cleanup.add(() => stageContext.close());
      const p1Context = await publicBrowserContext(browser);
      cleanup.add(() => p1Context.close());
      const p2Context = await publicBrowserContext(browser);
      cleanup.add(() => p2Context.close());

      try {
        const suffix = uniqueSuffix();
        const title = `Real WordCloud ${suffix}`;

        const createRes = await organizer.api.post("/api/word-clouds", {
          headers: organizer.mutatingHeaders(),
          data: {
            title,
            questions: [{ prompt: "One word about MeetStack?" }],
          },
        });
        expect(createRes.status(), await createRes.text()).toBe(201);
        const activity = (await createRes.json()) as { id: string };
        cleanup.add(async () => {
          await organizer.api.delete(`/api/word-clouds/${activity.id}`, {
            headers: organizer.mutatingHeaders(),
          });
        });

        const publishRes = await organizer.api.post(
          `/api/word-clouds/${activity.id}/publish`,
          { headers: organizer.mutatingHeaders(), data: {} },
        );
        expect(publishRes.status(), await publishRes.text()).toBe(200);

        const sessionRes = await organizer.api.post(
          `/api/word-clouds/${activity.id}/sessions`,
          { headers: organizer.mutatingHeaders(), data: {} },
        );
        expect(sessionRes.status(), await sessionRes.text()).toBe(201);
        const sessionBody = (await sessionRes.json()) as {
          id?: string;
          sessionId?: string;
          joinCode?: string;
          hostToken?: string;
          session?: { id: string; joinCode: string; hostToken?: string };
        };
        const session = {
          id:
            sessionBody.id ??
            sessionBody.sessionId ??
            sessionBody.session?.id ??
            "",
          joinCode: sessionBody.joinCode ?? sessionBody.session?.joinCode ?? "",
          hostToken:
            sessionBody.hostToken ?? sessionBody.session?.hostToken ?? "",
        };
        const sessionHeaders = {
          ...organizer.mutatingHeaders(),
          ...(session.hostToken
            ? { Authorization: `Bearer ${session.hostToken}` }
            : {}),
        };
        expect(session.id).toBeTruthy();
        expect(session.joinCode).toBeTruthy();

        const openRes = await organizer.api.post(
          `/api/word-cloud-sessions/${session.id}/open`,
          { headers: sessionHeaders, data: {} },
        );
        expect(openRes.status(), await openRes.text()).toBe(200);

        const stagePage = await stageContext.newPage();
        attachRealtimeProbe(stagePage);
        await stagePage.goto(`/interactions/wc-stage/${session.joinCode}`);
        await expect(stagePage.locator("body")).toContainText(
          session.joinCode,
          { timeout: 15000 },
        );

        const p1Page = await p1Context.newPage();
        await p1Page.goto(`/interactions/wc/${session.joinCode}`);
        await p1Page.getByRole("button", { name: /^Entrar$/i }).click();
        await p1Page
          .getByPlaceholder("Digite sua resposta...")
          .fill("  Resilience  ");
        await p1Page.getByRole("button", { name: /^Enviar$/i }).click();
        await expect(p1Page.getByText(/adicionada à nuvem/i)).toBeVisible({
          timeout: 15000,
        });

        const p2Page = await p2Context.newPage();
        await p2Page.goto(`/interactions/wc/${session.joinCode}`);
        await p2Page.getByRole("button", { name: /^Entrar$/i }).click();
        await p2Page
          .getByPlaceholder("Digite sua resposta...")
          .fill("resilience");
        await p2Page.getByRole("button", { name: /^Enviar$/i }).click();
        await expect(p2Page.getByText(/adicionada à nuvem/i)).toBeVisible({
          timeout: 15000,
        });

        await expect(stagePage.getByText(/Resilience \(2\)/i)).toBeVisible({
          timeout: 15000,
        });

        const resultsRes = await organizer.api.get(
          `/api/word-cloud-sessions/${session.id}/results`,
          { headers: sessionHeaders },
        );
        expect(resultsRes.status()).toBe(200);
        const results = (await resultsRes.json()) as Record<string, unknown>;
        expect(JSON.stringify(results).toLowerCase()).toContain("resilience");

        const finishRes = await organizer.api.post(
          `/api/word-cloud-sessions/${session.id}/finish`,
          { headers: sessionHeaders, data: {} },
        );
        expect(finishRes.status()).toBe(200);
      } finally {
        await cleanup.run();
      }
    });
  },
);
