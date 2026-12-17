import fastify, { type FastifyInstance } from "fastify";
import { io as connectClient, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CriticalRateLimiter } from "../src/critical-rate-limiter.js";
import type { LivePresentationService } from "@meetstack/module-live-presentations/server";
import {
  attachPresentationRealtime,
  attachQuizRealtime,
  attachRealtime,
} from "../src/realtime.js";

const apps: FastifyInstance[] = [];
const sockets: Socket[] = [];

afterEach(async () => {
  for (const socket of sockets.splice(0)) socket.disconnect();
  for (const app of apps.splice(0)) await app.close();
  vi.useRealTimers();
});

function countingLimiter() {
  const counts = new Map<string, number>();
  const keys: string[] = [];
  const limiter = {
    async consume(key: string, limit: number) {
      keys.push(key);
      const count = (counts.get(key) ?? 0) + 1;
      counts.set(key, count);
      return { allowed: count <= limit, retryAfterSeconds: 60 };
    },
  };
  return { keys, limiter: limiter as unknown as CriticalRateLimiter };
}

function connect(
  url: string,
  auth: Record<string, unknown>,
  extraHeaders?: Record<string, string>,
) {
  const socket = connectClient(url, {
    auth,
    extraHeaders,
    transports: ["websocket"],
    reconnection: false,
  });
  sockets.push(socket);
  return new Promise<Socket>((resolve, reject) => {
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

describe("quiz stage audio", () => {
  it("ignores repeated values and rate limits toggles from anonymous screens", async () => {
    const app = fastify();
    apps.push(app);
    const { limiter } = countingLimiter();
    const io = attachRealtime(app, limiter, true);
    const setStageStatus = vi.fn();
    attachQuizRealtime(
      io,
      {
        authorizeHost: () => undefined,
        authorizeParticipant: () => undefined,
        getPublicState: () => ({}),
        getHostState: () => ({}),
        setStageStatus,
        setRealtimeHook: () => undefined,
      },
      limiter,
    );
    const address = await app.listen({ port: 0, host: "127.0.0.1" });
    const screen = await connect(`${address}/quiz`, {
      sessionId: "quiz-1",
      role: "screen",
    });
    setStageStatus.mockClear();

    for (let i = 0; i < 10; i++) {
      screen.emit("quiz:stage:audio", { enabled: true });
    }
    for (let i = 0; i < 100; i++) {
      screen.emit("quiz:stage:audio", { enabled: i % 2 === 0 });
    }
    await new Promise((resolve) => setTimeout(resolve, 300));

    const audioUpdates = setStageStatus.mock.calls.filter(
      ([, , enabled]) => enabled !== undefined,
    );
    expect(audioUpdates.length).toBe(30);
    expect(audioUpdates[0]![2]).toBe(true);
    expect(audioUpdates[1]![2]).toBe(false);
  });
});

describe("presentation icebreaker bot", () => {
  it("emits bot reactions to active presentation rooms when the host enabled it", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    const app = fastify();
    apps.push(app);
    const { limiter } = countingLimiter();
    const io = attachRealtime(app, limiter, true);
    const publicState = {
      isPresenting: true,
      bot: { on: true, enabled: true },
      reactions: { "🔥": 2 },
    };
    const service = {
      publicState: async () => publicState,
      recordAudienceCount: () => undefined,
    } as unknown as LivePresentationService;
    attachPresentationRealtime(app, io, service, limiter);
    const address = await app.listen({ port: 0, host: "127.0.0.1" });
    const audience = await connect(`${address}/presentations`, {
      code: "ABC123",
      role: "audience",
    });
    const burst = new Promise<Record<string, unknown>>((resolve) =>
      audience.once("presentation:reaction_burst", resolve),
    );
    await vi.advanceTimersByTimeAsync(5000);
    expect(await burst).toMatchObject({
      reactions: { "🔥": 2 },
      burst: [{ emoji: expect.any(String) }],
    });
  });
});

describe("socket client IP", () => {
  it("keys connection quotas by the forwarded client IP behind a trusted proxy", async () => {
    const app = fastify();
    apps.push(app);
    const { keys, limiter } = countingLimiter();
    const io = attachRealtime(
      app,
      limiter,
      true,
      undefined,
      undefined,
      undefined,
      ["127.0.0.1", "::1"],
    );
    attachQuizRealtime(
      io,
      {
        authorizeHost: () => undefined,
        authorizeParticipant: () => undefined,
        getPublicState: () => ({}),
        getHostState: () => ({}),
        setRealtimeHook: () => undefined,
      },
      limiter,
    );
    const address = await app.listen({ port: 0, host: "127.0.0.1" });
    await connect(
      `${address}/quiz`,
      { sessionId: "quiz-1", role: "screen" },
      { "x-forwarded-for": "203.0.113.7" },
    );
    expect(keys).toContain("quiz-socket:203.0.113.7");
  });
});
