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
  "Live Quiz real integration",
  { tag: "@real-integration" },
  () => {
    test.beforeAll(async () => assertRealInfrastructureReady());

    test("creates quiz, runs live session across organizer/participants/stage, scores answers, and computes ranking", async ({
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
        const title = `Real Quiz ${suffix}`;

        const createRes = await organizer.api.post("/api/quizzes", {
          headers: organizer.mutatingHeaders(),
          data: { title, description: "Real integration quiz" },
        });
        expect(createRes.status()).toBe(201);
        const quiz = (await createRes.json()) as { id: string };
        cleanup.add(async () => {
          await organizer.api.delete(`/api/quizzes/${quiz.id}`, {
            headers: organizer.mutatingHeaders(),
          });
        });

        const qRes = await organizer.api.post(
          `/api/quizzes/${quiz.id}/questions`,
          {
            headers: organizer.mutatingHeaders(),
            data: {
              type: "multiple_choice",
              title: "What is 2 + 2?",
              timeLimitSeconds: 30,
              maxPoints: 1000,
              options: [
                { id: "opt-1", content: "3", isCorrect: false, position: 0 },
                { id: "opt-2", content: "4", isCorrect: true, position: 1 },
                { id: "opt-3", content: "5", isCorrect: false, position: 2 },
              ],
            },
          },
        );
        expect(qRes.status(), await qRes.text()).toBe(201);

        const publishRes = await organizer.api.post(
          `/api/quizzes/${quiz.id}/publish`,
          { headers: organizer.mutatingHeaders() },
        );
        expect(publishRes.status()).toBe(200);

        const sessionRes = await organizer.api.post(
          `/api/quizzes/${quiz.id}/sessions`,
          { headers: organizer.mutatingHeaders(), data: {} },
        );
        expect(sessionRes.status()).toBe(201);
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

        const stagePage = await stageContext.newPage();
        attachRealtimeProbe(stagePage);
        await stagePage.goto(`/interactions/stage/${session.joinCode}`);
        await expect(stagePage.locator("body")).toContainText(title, {
          timeout: 15000,
        });

        const p1Page = await p1Context.newPage();
        await p1Page.goto(`/interactions/session/${session.joinCode}`);
        await p1Page.getByLabel("Seu nome").fill(`Winner ${suffix}`);
        await p1Page
          .getByRole("button", { name: /^Participar do quiz$/i })
          .click();
        await expect(p1Page.getByText(`Winner ${suffix}`).first()).toBeVisible({
          timeout: 15000,
        });

        const p2Page = await p2Context.newPage();
        await p2Page.goto(`/interactions/session/${session.joinCode}`);
        await p2Page.getByLabel("Seu nome").fill(`RunnerUp ${suffix}`);
        await p2Page
          .getByRole("button", { name: /^Participar do quiz$/i })
          .click();
        await expect(
          p2Page.getByText(`RunnerUp ${suffix}`).first(),
        ).toBeVisible({ timeout: 15000 });

        const startRes = await organizer.api.post(
          `/api/quiz-sessions/${session.id}/start`,
          {
            headers: sessionHeaders,
            data: {},
          },
        );
        expect(startRes.status(), await startRes.text()).toBe(200);

        expect(
          (
            await organizer.api.post(
              `/api/quiz-sessions/${session.id}/start-question`,
              { headers: sessionHeaders, data: {} },
            )
          ).status(),
        ).toBe(200);

        await expect(p1Page.getByText("What is 2 + 2?")).toBeVisible({
          timeout: 15000,
        });
        await p1Page.getByRole("button", { name: /4/ }).last().click();

        await expect(p2Page.getByText("What is 2 + 2?")).toBeVisible({
          timeout: 15000,
        });
        await p2Page.getByRole("button", { name: /3/ }).last().click();

        expect(
          (
            await organizer.api.post(
              `/api/quiz-sessions/${session.id}/close-question`,
              { headers: sessionHeaders, data: {} },
            )
          ).status(),
        ).toBe(200);
        expect(
          (
            await organizer.api.post(
              `/api/quiz-sessions/${session.id}/reveal-answer`,
              { headers: sessionHeaders, data: {} },
            )
          ).status(),
        ).toBe(200);
        expect(
          (
            await organizer.api.post(
              `/api/quiz-sessions/${session.id}/leaderboard`,
              { headers: sessionHeaders, data: {} },
            )
          ).status(),
        ).toBe(200);
        expect(
          (
            await organizer.api.post(
              `/api/quiz-sessions/${session.id}/finish`,
              { headers: sessionHeaders, data: {} },
            )
          ).status(),
        ).toBe(200);

        const resultsRes = await organizer.api.get(
          `/api/quiz-sessions/${session.id}/results`,
          { headers: sessionHeaders },
        );
        expect(resultsRes.status()).toBe(200);
        const results = (await resultsRes.json()) as {
          leaderboard: Array<{ displayName: string; score: number }>;
        };
        expect(results.leaderboard.length).toBeGreaterThanOrEqual(2);
        expect(results.leaderboard[0].displayName).toBe(`Winner ${suffix}`);
        expect(results.leaderboard[0].score).toBeGreaterThanOrEqual(
          results.leaderboard[1].score,
        );

        await expect(stagePage.locator("body")).toContainText(
          `Winner ${suffix}`,
          { timeout: 15000 },
        );
      } finally {
        await cleanup.run();
      }
    });
  },
);
