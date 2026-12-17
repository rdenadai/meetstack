import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createRealtimeEnvelope,
  RealtimeChannels,
  validateRealtimeEnvelope,
  type CreateEnvelopeOptions,
} from "../src/index.js";

const SESSION_ID = "11111111-2222-4333-8444-555555555555";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function baseOptions(
  overrides: Partial<CreateEnvelopeOptions> = {},
): CreateEnvelopeOptions {
  return {
    sessionId: SESSION_ID,
    toolId: "live-raffle",
    event: "raffle:winners",
    payload: { roundNumber: 1 },
    producerRole: "host",
    ...overrides,
  };
}

describe("createRealtimeEnvelope", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("stamps a fresh UUID and the current clock time on every envelope", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-25T14:00:00.000Z"));

    const first = createRealtimeEnvelope(baseOptions());
    const second = createRealtimeEnvelope(baseOptions());

    expect(first.id).toMatch(UUID_PATTERN);
    expect(second.id).toMatch(UUID_PATTERN);
    expect(first.id).not.toBe(second.id);
    expect(first.timestamp).toBe(Date.parse("2026-11-25T14:00:00.000Z"));
  });

  it("defaults version to 1 but keeps an explicit version, including 0", () => {
    expect(createRealtimeEnvelope(baseOptions()).version).toBe(1);
    expect(createRealtimeEnvelope(baseOptions({ version: 7 })).version).toBe(7);
    expect(createRealtimeEnvelope(baseOptions({ version: 0 })).version).toBe(0);
  });

  it("passes the payload through untouched", () => {
    const payload = { nested: { list: [1, 2, 3] }, flag: false };
    expect(createRealtimeEnvelope(baseOptions({ payload })).payload).toEqual(
      payload,
    );
  });

  it.each([
    ["non-UUID session id", { sessionId: "session-1" }],
    ["single-character tool id", { toolId: "x" }],
    ["empty event name", { event: "" }],
    ["negative version", { version: -1 }],
    ["fractional version", { version: 1.5 }],
  ])("rejects a %s", (_label, overrides) => {
    expect(() => createRealtimeEnvelope(baseOptions(overrides))).toThrow();
  });

  it("rejects producer roles outside the session role set", () => {
    const options = {
      ...baseOptions(),
      producerRole: "admin",
    } as unknown as CreateEnvelopeOptions;
    expect(() => createRealtimeEnvelope(options)).toThrow();
  });
});

describe("validateRealtimeEnvelope", () => {
  const valid = {
    id: "22222222-3333-4444-8555-666666666666",
    sessionId: SESSION_ID,
    toolId: "live-presentations",
    event: "slide:changed",
    payload: { slideIndex: 2 },
    timestamp: 1_700_000_000_000,
    producerRole: "screen",
  };

  it("fills the default version when the wire message omits it", () => {
    expect(validateRealtimeEnvelope(valid).version).toBe(1);
  });

  it.each([
    ["zero timestamp", { timestamp: 0 }],
    ["fractional timestamp", { timestamp: 1.5 }],
    ["string timestamp", { timestamp: "1700000000000" }],
    ["non-UUID id", { id: "msg-1" }],
    ["unknown producer role", { producerRole: "public" }],
  ])("rejects a %s", (_label, overrides) => {
    expect(() =>
      validateRealtimeEnvelope({ ...valid, ...overrides }),
    ).toThrow();
  });

  it.each(["id", "sessionId", "toolId", "event", "timestamp", "producerRole"])(
    "rejects a message missing %s",
    (field) => {
      const message: Record<string, unknown> = { ...valid };
      delete message[field];
      expect(() => validateRealtimeEnvelope(message)).toThrow();
    },
  );

  it.each([null, undefined, "envelope", 42])(
    "rejects non-object input %j",
    (input) => {
      expect(() => validateRealtimeEnvelope(input)).toThrow();
    },
  );
});

describe("RealtimeChannels", () => {
  it("keeps participant channels apart from role channels with the same suffix", () => {
    expect(RealtimeChannels.participant(SESSION_ID, "host")).not.toBe(
      RealtimeChannels.sessionRole(SESSION_ID, "host"),
    );
  });

  it("scopes every channel under its session prefix", () => {
    const prefix = RealtimeChannels.session(SESSION_ID);
    expect(RealtimeChannels.sessionRole(SESSION_ID, "participant")).toMatch(
      new RegExp(`^${prefix}:`),
    );
    expect(RealtimeChannels.participant(SESSION_ID, "p-1")).toMatch(
      new RegExp(`^${prefix}:`),
    );
    expect(RealtimeChannels.session("other")).not.toBe(prefix);
  });
});
