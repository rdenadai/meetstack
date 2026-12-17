import { describe, expect, it } from "vitest";
import {
  RaffleCodeSchema,
  RaffleCreateSchema,
  RaffleDrawInputSchema,
  RaffleParticipantInputSchema,
  RaffleSocketAuthSchema,
} from "../src/index.js";

describe("RaffleCodeSchema", () => {
  it("trims and uppercases before validating the public code", () => {
    expect(RaffleCodeSchema.parse("  abc234 ")).toBe("ABC234");
  });

  it.each(["ABC23", "ABC2345", "AB 234", ""])("rejects %j", (code) => {
    expect(RaffleCodeSchema.safeParse(code).success).toBe(false);
  });
});

describe("RaffleParticipantInputSchema", () => {
  it("normalizes NFKC and collapses whitespace in names", () => {
    expect(
      RaffleParticipantInputSchema.parse({ name: "  Ana \t  Maria\n " }).name,
    ).toBe("Ana Maria");
    expect(RaffleParticipantInputSchema.parse({ name: "Ｊｏａｏ" }).name).toBe(
      "Joao",
    );
  });

  it.each([
    ["control character", "Ana\u0000Maria"],
    ["zero-width format character", "Ana\u200bMaria"],
    ["single character after trim", "  A  "],
    ["over 100 characters", "x".repeat(101)],
  ])("rejects a name with %s", (_label, name) => {
    expect(RaffleParticipantInputSchema.safeParse({ name }).success).toBe(
      false,
    );
  });

  it("strips formatting from phone numbers down to digits", () => {
    expect(
      RaffleParticipantInputSchema.parse({
        name: "Ana",
        phone: "+55 (62) 99999-1111",
      }).phone,
    ).toBe("5562999991111");
  });

  it.each([
    ["letters", "55 62 9999 abcd"],
    ["fewer than 7 digits", "123-45"],
    ["more than 15 digits", "1234567890123456"],
    ["only punctuation", "() -"],
  ])("rejects a phone with %s", (_label, phone) => {
    expect(
      RaffleParticipantInputSchema.safeParse({ name: "Ana", phone }).success,
    ).toBe(false);
  });

  it("rejects unknown keys", () => {
    expect(
      RaffleParticipantInputSchema.safeParse({ name: "Ana", email: "a@b.co" })
        .success,
    ).toBe(false);
  });
});

describe("RaffleCreateSchema", () => {
  it("defaults to one winner per draw without repeats", () => {
    expect(RaffleCreateSchema.parse({ title: "Sorteio" })).toEqual({
      title: "Sorteio",
      maxWinnersPerDraw: 1,
      allowRepeatWinners: false,
    });
  });

  it.each([
    [
      "internal storage path",
      "/api/storage/files/11111111-2222-4333-8444-555555555555",
      true,
    ],
    ["https URL", "https://cdn.example.com/prize.png", true],
    ["javascript URL", "javascript:alert(1)", false],
    ["URL with credentials", "https://user:pass@example.com/prize.png", false],
    ["relative path outside storage", "/etc/passwd", false],
  ])("prizeImageUrl as %s is valid: %j", (_label, prizeImageUrl, expected) => {
    expect(
      RaffleCreateSchema.safeParse({ title: "Sorteio", prizeImageUrl }).success,
    ).toBe(expected);
  });

  it("bounds maxWinnersPerDraw and rejects unknown keys", () => {
    expect(
      RaffleCreateSchema.safeParse({ title: "Sorteio", maxWinnersPerDraw: 0 })
        .success,
    ).toBe(false);
    expect(
      RaffleCreateSchema.safeParse({
        title: "Sorteio",
        maxWinnersPerDraw: 1001,
      }).success,
    ).toBe(false);
    expect(
      RaffleCreateSchema.safeParse({ title: "Sorteio", hostToken: "x" })
        .success,
    ).toBe(false);
  });
});

describe("RaffleDrawInputSchema", () => {
  it.each([
    [{ roundNumber: 1, count: 1 }, true],
    [{ roundNumber: 1, count: 1000 }, true],
    [{ roundNumber: 0, count: 1 }, false],
    [{ roundNumber: 1, count: 0 }, false],
    [{ roundNumber: 1, count: 1001 }, false],
  ])("%j is valid: %j", (input, expected) => {
    expect(RaffleDrawInputSchema.safeParse(input).success).toBe(expected);
  });
});

describe("RaffleSocketAuthSchema", () => {
  it("normalizes the code and defaults the role to participant", () => {
    expect(RaffleSocketAuthSchema.parse({ code: "abc234" })).toEqual({
      code: "ABC234",
      role: "participant",
    });
  });

  it("caps host token length", () => {
    expect(
      RaffleSocketAuthSchema.safeParse({
        code: "ABC234",
        role: "host",
        hostToken: "x".repeat(129),
      }).success,
    ).toBe(false);
  });
});
