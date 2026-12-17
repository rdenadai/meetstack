import { describe, expect, it } from "vitest";
import {
  CreateSessionInputSchema,
  JoinSessionInputSchema,
  SessionSchema,
} from "../src/index.js";

const validSession = {
  id: "11111111-2222-4333-8444-555555555555",
  publicCode: "ABC234",
  toolId: "live-raffle",
  createdAt: "2026-11-25T14:00:00.000Z",
};

describe("SessionSchema", () => {
  it("defaults status to pending and version to 1", () => {
    const parsed = SessionSchema.parse(validSession);
    expect(parsed.status).toBe("pending");
    expect(parsed.version).toBe(1);
  });

  it.each(["abc234", "ABC23", "ABC2345", "ABC-23", "ÁBC234"])(
    "rejects public code %j",
    (publicCode) => {
      expect(
        SessionSchema.safeParse({ ...validSession, publicCode }).success,
      ).toBe(false);
    },
  );

  it("requires ISO datetimes for createdAt and expiresAt", () => {
    expect(
      SessionSchema.safeParse({ ...validSession, createdAt: "yesterday" })
        .success,
    ).toBe(false);
    expect(
      SessionSchema.safeParse({ ...validSession, expiresAt: "2026-11-25" })
        .success,
    ).toBe(false);
  });

  it("rejects a negative version and unknown statuses", () => {
    expect(
      SessionSchema.safeParse({ ...validSession, version: -1 }).success,
    ).toBe(false);
    expect(
      SessionSchema.safeParse({ ...validSession, status: "archived" }).success,
    ).toBe(false);
  });
});

describe("JoinSessionInputSchema", () => {
  it("uppercases the public code and defaults the role to participant", () => {
    const parsed = JoinSessionInputSchema.parse({
      publicCode: "abc234",
      participantName: "Ana",
    });
    expect(parsed.publicCode).toBe("ABC234");
    expect(parsed.role).toBe("participant");
  });

  it("enforces participant name bounds", () => {
    const base = { publicCode: "ABC234" };
    expect(
      JoinSessionInputSchema.safeParse({ ...base, participantName: "A" })
        .success,
    ).toBe(false);
    expect(
      JoinSessionInputSchema.safeParse({
        ...base,
        participantName: "x".repeat(51),
      }).success,
    ).toBe(false);
  });
});

describe("CreateSessionInputSchema", () => {
  it.each([
    [1, true],
    [86_400, true],
    [0, false],
    [86_401, false],
    [1.5, false],
  ])("expiresInSeconds=%j is valid: %j", (expiresInSeconds, expected) => {
    expect(
      CreateSessionInputSchema.safeParse({
        toolId: "live-raffle",
        expiresInSeconds,
      }).success,
    ).toBe(expected);
  });
});
