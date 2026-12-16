import { randomUUID } from "node:crypto";
import { describe, it, expect } from "vitest";
import { io, type Socket } from "socket.io-client";
import { buildServer } from "../src/server.js";
import {
  bootstrapAdminSession,
  createAndLoginRoleUser,
} from "./helpers/auth-test-helper.js";

describe.each(["quiz", "wordcloud"])("%s IAM and realtime", (kind) => {
  it("isolates sessions and public participation, including after logout", async () => {
    const app = buildServer();
    const origin = await app.listen({ host: "127.0.0.1", port: 0 });
    const sockets: Socket[] = [];
    try {
      const admin = await bootstrapAdminSession(app);
      const quiz = kind === "quiz";
      const collection = quiz ? "/api/quizzes" : "/api/word-clouds";
      const sessions = quiz ? "quiz-sessions" : "word-cloud-sessions";
      const payload = quiz
        ? { title: "Test quiz" }
        : { title: "Test cloud", questions: [{ prompt: "Word?" }] };
      expect(
        (
          await app.inject({
            url: collection,
            headers: { "x-user-role": "admin" },
          })
        ).statusCode,
      ).toBe(401);
      expect(
        (await app.inject({ url: collection, headers: admin.headers }))
          .statusCode,
      ).toBe(200);
      expect(
        (
          await app.inject({
            method: "POST",
            url: collection,
            payload,
            headers: { cookie: admin.cookie },
          })
        ).statusCode,
      ).toBe(403);
      async function create() {
        const item = await app.inject({
          method: "POST",
          url: collection,
          headers: admin.headers,
          payload,
        });
        expect(item.statusCode).toBe(201);
        const url = collection + "/" + item.json().id;
        if (quiz) {
          const q = await app.inject({
            method: "POST",
            url: url + "/questions",
            headers: admin.headers,
            payload: {
              type: "single_choice",
              title: "Select",
              timeLimitSeconds: 30,
              scoringMode: "fixed",
              maxPoints: 500,
              options: [
                { id: "a", content: "A", position: 0, isCorrect: true },
                { id: "b", content: "B", position: 1, isCorrect: false },
              ],
            },
          });
          expect(q.statusCode).toBe(201);
        }
        const pub = await app.inject({
          method: "POST",
          url: url + "/publish",
          headers: admin.headers,
        });
        expect(pub.statusCode).toBe(200);
        const res = await app.inject({
          method: "POST",
          url: url + "/sessions",
          headers: admin.headers,
        });
        expect(res.statusCode).toBe(201);
        return res.json();
      }
      const a = await create(),
        b = await create();
      const { sessionId, hostToken, joinCode } = a;
      const base = "/api/" + sessions + "/" + sessionId;
      const publicBase = "/api/public/" + sessions + "/";
      const join = await app.inject({
        method: "POST",
        url: publicBase + joinCode + "/join",
        payload: { displayName: "Guest" },
      });
      expect(join.statusCode).toBe(201);
      const { participantId, participantToken } = join.json();
      const headers = {
        ...admin.headers,
        authorization: "Bearer " + hostToken,
      };
      async function connect(
        auth: Record<string, unknown>,
        cookie?: string,
        allowed = true,
      ) {
        const client = io(origin + "/" + kind, {
          autoConnect: false,
          transports: ["websocket"],
          reconnection: false,
          auth: { sessionId, ...auth },
          extraHeaders: cookie ? { cookie } : undefined,
        });
        sockets.push(client);
        const result = await new Promise<string>((resolve) => {
          client.once("connect", () => resolve("connected"));
          client.once("connect_error", (e) => resolve(e.message));
          client.connect();
        });
        if (allowed) expect(result).toBe("connected");
        else expect(result).toMatch(/recusado/);
        return client;
      }
      const host = { role: "host", hostToken };
      await connect({ ...host, hostToken: b.hostToken }, admin.cookie, false);
      await connect(
        { ...host, hostToken: participantToken },
        admin.cookie,
        false,
      );
      await connect(host, undefined, false);
      const operator = await connect(host, admin.cookie);
      const screen = await connect({ role: "screen" });
      const guest = { role: "participant", participantId, participantToken };
      await connect({ ...guest, sessionId: b.sessionId }, undefined, false);
      (await connect(guest)).disconnect();
      await connect(guest);
      for (const suffix of ["results", "export"]) {
        const response = await app.inject({
          url: base + "/" + suffix,
          headers: { authorization: "Bearer " + b.hostToken },
        });
        expect([401, 403]).toContain(response.statusCode);
      }
      const action = quiz ? "/start" : "/open";
      const rejected = await app.inject({
        method: "POST",
        url: base + action,
        headers: { authorization: "Bearer " + participantToken },
      });
      expect([401, 403]).toContain(rejected.statusCode);
      const featureKey = quiz ? "quiz" : "word_cloud";
      app.featureAccess.updateConfiguration(featureKey, { allowed: true });
      const delegated = await connect(host);
      const revoked = new Promise<void>((resolve) =>
        delegated.once("disconnect", () => resolve()),
      );
      app.featureAccess.updateConfiguration(featureKey, { allowed: false });
      await revoked;
      expect(operator.connected).toBe(true);
      expect(screen.connected).toBe(true);
      await connect(host, undefined, false);
      expect(
        (await app.inject({ method: "POST", url: base + action, headers }))
          .statusCode,
      ).toBe(200);
      if (!quiz) {
        const response = await app.inject({
          method: "POST",
          url: publicBase + sessionId + "/responses",
          payload: { participantId, participantToken, text: "cloud" },
        });
        expect(response.statusCode).toBe(201);
        const state =
          publicBase + sessionId + "/state?participantId=" + participantId;
        expect(
          (
            await app.inject({
              url: state,
              headers: { authorization: "Bearer " + participantToken },
            })
          ).statusCode,
        ).toBe(200);
        expect(
          (
            await app.inject({
              url: state,
              headers: { authorization: "Bearer " + b.hostToken },
            })
          ).statusCode,
        ).toBe(401);
        const mod = await app.inject({
          method: "PATCH",
          url:
            base + "/responses/" + response.json().response.id + "/moderation",
          headers,
          payload: { status: "hidden" },
        });
        expect(mod.statusCode).toBe(200);
        expect(
          (await app.inject({ method: "POST", url: base + "/finish", headers }))
            .statusCode,
        ).toBe(200);
        expect(
          (await app.inject({ url: base + "/results", headers: admin.headers }))
            .statusCode,
        ).toBe(200);
      }
      const disconnected = new Promise<void>((resolve) =>
        operator.once("disconnect", () => resolve()),
      );
      await app.inject({
        method: "POST",
        url: "/api/auth/logout",
        headers: admin.headers,
      });
      await disconnected;
      await connect(host, admin.cookie, false);
      expect((await app.inject({ url: base, headers })).statusCode).toBe(401);
      expect(
        (await app.inject({ url: collection, headers: admin.headers }))
          .statusCode,
      ).toBe(401);
    } finally {
      for (const socket of sockets) socket.disconnect();
      await app.close();
    }
  }, 15000);
});

it("checks both catalogs against system and updated custom roles in the same session", async () => {
  const app = buildServer();
  try {
    const admin = await bootstrapAdminSession(app);
    const catalogs = ["/api/quizzes", "/api/word-clouds"];
    for (const role of ["organizer", "host", "moderator", "viewer"] as const) {
      const user = await createAndLoginRoleUser(app, admin, {
        role,
        name: "Test " + role,
        email: role + "@meetstack.test",
        password: randomUUID(),
      });
      for (const url of catalogs) {
        const list = await app.inject({ url, headers: user.headers });
        expect(list.statusCode).toBe(role === "organizer" ? 200 : 403);
      }
      if (role !== "viewer") continue;
      const custom = await app.inject({
        method: "POST",
        url: "/api/admin/roles",
        headers: admin.headers,
        payload: {
          slug: "quiz-editor",
          displayName: "Quiz Editor",
          permissions: ["quiz.manage"],
        },
      });
      expect(custom.statusCode).toBe(201);
      const assigned = await app.inject({
        method: "POST",
        url: "/api/admin/users/" + user.userId + "/roles",
        headers: admin.headers,
        payload: { roleId: custom.json().role.id },
      });
      expect(assigned.statusCode).toBe(200);
      const permissions = await app.inject({
        url: "/api/auth/me/permissions?workspaceId=default",
        headers: user.headers,
      });
      expect(permissions.json().permissions).toContain("quiz.manage");
      expect(
        (await app.inject({ url: "/api/quizzes", headers: user.headers }))
          .statusCode,
      ).toBe(200);
      expect(
        (await app.inject({ url: "/api/word-clouds", headers: user.headers }))
          .statusCode,
      ).toBe(403);
      expect(
        (
          await app.inject({
            method: "POST",
            url: "/api/quizzes",
            headers: user.headers,
            payload: { title: "Denied" },
          })
        ).statusCode,
      ).toBe(403);
      expect(
        (
          await app.inject({
            url: "/api/quizzes?workspaceId=foreign",
            headers: user.headers,
          })
        ).statusCode,
      ).toBe(403);
    }
  } finally {
    await app.close();
  }
});
