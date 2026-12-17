import { describe, expect, it } from "vitest";
import { CriticalRateLimiter } from "../src/critical-rate-limiter.js";
import { RedisUnavailableError } from "@meetstack/core/server";

describe("CriticalRateLimiter", () => {
  it("fails closed even if a strict cache surfaces an unexpected provider error", async () => {
    const limiter = new CriticalRateLimiter({
      strictMode: true,
      rateLimit: async () => {
        throw new Error("Provider detail");
      },
    });
    await expect(limiter.consume("critical", 10, 60)).rejects.toThrow(
      "Redis unavailable",
    );
  });
  it("never converts strict distributed failures into an allowed local request", async () => {
    const limiter = new CriticalRateLimiter({
      rateLimit: async () => {
        throw new RedisUnavailableError();
      },
    });
    await expect(limiter.consume("critical", 10, 60)).rejects.toBeInstanceOf(
      RedisUnavailableError,
    );
  });
  it("keeps a sliding window during Redis failure and reconnection", async () => {
    let now = 0;
    let online = false;
    const cache = {
      rateLimit: async () => {
        if (!online) throw new Error("offline");
        return { allowed: true, remaining: 100, retryAfterSeconds: 60 };
      },
    };
    const limiter = new CriticalRateLimiter(cache, () => now);
    expect((await limiter.consume("key", 2, 60)).allowed).toBe(true);
    now = 30000;
    expect((await limiter.consume("key", 2, 60)).allowed).toBe(true);
    online = true;
    expect((await limiter.consume("key", 2, 60)).allowed).toBe(false);
    now = 60000;
    expect((await limiter.consume("key", 2, 60)).allowed).toBe(true);
    expect((await limiter.consume("key", 2, 60)).allowed).toBe(false);
  });

  const allowAll = {
    rateLimit: async () => ({
      allowed: true,
      remaining: 0,
      retryAfterSeconds: 60,
    }),
  };

  it("evicts the least recently used quota instead of denying new keys at capacity", async () => {
    const limiter = new CriticalRateLimiter(allowAll, () => 0, 2);
    expect((await limiter.consume("a", 2, 60)).allowed).toBe(true);
    expect((await limiter.consume("b", 2, 60)).allowed).toBe(true);
    expect((await limiter.consume("a", 2, 60)).allowed).toBe(true);
    // Map is full of live keys: a new key must still be served.
    expect((await limiter.consume("c", 2, 60)).allowed).toBe(true);
    // "a" was used recently and kept its quota; "b" was evicted.
    expect((await limiter.consume("a", 2, 60)).allowed).toBe(false);
    expect((await limiter.consume("b", 2, 60)).allowed).toBe(true);
  });

  it("drops expired quotas before evicting live ones", async () => {
    let now = 0;
    const limiter = new CriticalRateLimiter(allowAll, () => now, 2);
    await limiter.consume("long", 1, 120);
    await limiter.consume("short", 1, 60);
    now = 60001;
    expect((await limiter.consume("other", 1, 60)).allowed).toBe(true);
    expect((await limiter.consume("long", 1, 120)).allowed).toBe(false);
  });
});
