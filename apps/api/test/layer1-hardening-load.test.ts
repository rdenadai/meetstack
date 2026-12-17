import { MascotRacerService } from "@meetstack/module-mascot-racer/server";
import { bootstrapAdminSession } from "./helpers/auth-test-helper.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { buildServer } from "../src/server.js";

describe("Cycle 02 — Layer 1 Integrated Hardening, Concurrency & Load", () => {
  let app: FastifyInstance;
  let admin: Awaited<ReturnType<typeof bootstrapAdminSession>>;

  beforeEach(async () => {
    app = buildServer();
    await app.ready();
    admin = await bootstrapAdminSession(app);
  });

  afterEach(async () => {
    await app.close();
  });

  it("handles 300 concurrent Mascot Racer participants within LAN latency budget and zero dropped entrants", async () => {
    const createRace = await app.inject({
      method: "POST",
      url: "/api/mascot-racer/races",
      headers: admin.headers,
      payload: {
        title: "Load Test 300",
        themeId: "robot",
        durationSeconds: 6,
        winnerCount: 3,
      },
    });
    expect(createRace.statusCode).toBe(201);
    const raceId = createRace.json().id as string;

    const createSession = await app.inject({
      method: "POST",
      url: `/api/mascot-racer/races/${raceId}/sessions`,
      headers: admin.headers,
    });
    expect(createSession.statusCode).toBe(201);
    const { code, hostToken } = createSession.json() as {
      code: string;
      hostToken: string;
    };

    const latencies: number[] = [];
    const participants: Array<{
      participantId: string;
      participantToken: string;
    }> = [];
    const batchSize = 50;
    for (let b = 0; b < 6; b++) {
      await Promise.all(
        Array.from({ length: batchSize }, async (_, idx) => {
          const t0 = performance.now();
          const res = await app.inject({
            method: "POST",
            url: `/api/mascot-racer/sessions/${code}/join`,
            headers: { "x-forwarded-for": `10.0.${b}.${idx + 1}` },
            payload: { name: `Participant ${b * batchSize + idx + 1}` },
          });
          latencies.push(performance.now() - t0);
          expect(res.statusCode).toBe(200);
          const joined = res.json() as {
            participantId: string;
            participantToken: string;
          };
          participants.push(joined);
        }),
      );
    }

    latencies.sort((a, b) => a - b);
    const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
    expect(p95).toBeLessThan(500);

    // Unauthorized start rejected
    const unauthStart = await app.inject({
      method: "POST",
      url: `/api/mascot-racer/sessions/${code}/start`,
      payload: { skipCountdown: true },
    });
    expect(unauthStart.statusCode).toBe(401);

    // Ready Check gate: start rejected with 409 while participants are not ready
    const notReadyStart = await app.inject({
      method: "POST",
      url: `/api/mascot-racer/sessions/${code}/start`,
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: { skipCountdown: true },
    });
    expect(notReadyStart.statusCode).toBe(409);

    expect(participants.length).toBe(300);

    // Close registrations before starting
    const closeRegRes = await app.inject({
      method: "POST",
      url: `/api/mascot-racer/sessions/${code}/registration`,
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: { open: false },
    });
    expect(closeRegRes.statusCode).toBe(200);

    // Selection requires the participant's own bearer token
    const victim = participants[0]!;
    const forged = await app.inject({
      method: "POST",
      url: `/api/mascot-racer/sessions/${code}/participants/${victim.participantId}/selection`,
      headers: { Authorization: `Bearer ${participants[1]!.participantToken}` },
      payload: { ready: false },
    });
    expect(forged.statusCode).toBe(403);
    const anonymous = await app.inject({
      method: "POST",
      url: `/api/mascot-racer/sessions/${code}/participants/${victim.participantId}/selection`,
      payload: { ready: false },
    });
    expect(anonymous.statusCode).toBe(401);

    // Mark all 300 participants ready
    for (let b = 0; b < participants.length; b += batchSize) {
      await Promise.all(
        participants.slice(b, b + batchSize).map(async (participant) => {
          const readyRes = await app.inject({
            method: "POST",
            url: `/api/mascot-racer/sessions/${code}/participants/${participant.participantId}/selection`,
            headers: {
              Authorization: `Bearer ${participant.participantToken}`,
            },
            payload: { mascotId: "duck", paletteId: "original", ready: true },
          });
          expect(readyRes.statusCode).toBe(200);
        }),
      );
    }

    // Authorized start freezes 300 participants and groups into <=24 peloton lanes
    const startRes = await app.inject({
      method: "POST",
      url: `/api/mascot-racer/sessions/${code}/start`,
      headers: { Authorization: `Bearer ${hostToken}` },
      payload: { skipCountdown: true },
    });
    expect(startRes.statusCode).toBe(200);
    const state = startRes.json();
    expect(state.participantCount).toBe(300);
    expect(state.winners).toHaveLength(0); // anti-leak before reveal
    const totalRepresented = (
      state.racers as Array<{ pelotonSize: number }>
    ).reduce((s, r) => s + r.pelotonSize, 0);
    expect(totalRepresented).toBe(300);

    // Late join after lock is rejected
    const lateJoin = await app.inject({
      method: "POST",
      url: `/api/mascot-racer/sessions/${code}/join`,
      payload: { name: "Late Runner" },
    });
    expect(lateJoin.statusCode).toBe(403);
  });

  it("ignores forged workspace selectors for authenticated race lists", async () => {
    const createRes = await app.inject({
      method: "POST",
      url: "/api/mascot-racer/races",
      headers: admin.headers,
      payload: { title: "Alpha Exclusive", themeId: "space" },
    });
    expect(createRes.statusCode).toBe(201);
    const raceId = createRes.json().id as string;

    const betaList = await app.inject({
      method: "GET",
      url: "/api/mascot-racer/races",
      headers: { ...admin.headers, "x-workspace-id": "ws-beta" },
    });
    expect(betaList.statusCode).toBe(200);
    expect(betaList.json().races).toContainEqual(
      expect.objectContaining({ id: raceId }),
    );
    const ownList = await app.inject({
      url: "/api/mascot-racer/races",
      headers: admin.headers,
    });
    expect(ownList.statusCode).toBe(200);
    expect(
      (ownList.json().races as Array<{ id: string }>).some(
        (r) => r.id === raceId,
      ),
    ).toBe(true);
  });
  it("isolates races between distinct server-selected workspaces", () => {
    const service = new MascotRacerService(null);
    const race = service.createRace(
      { title: "Alpha Exclusive", themeId: "space" },
      "ws-alpha",
    );
    expect(
      service.listRaces("ws-alpha").some((item) => item.id === race.id),
    ).toBe(true);
    expect(
      service.listRaces("ws-beta").some((item) => item.id === race.id),
    ).toBe(false);
  });
});
