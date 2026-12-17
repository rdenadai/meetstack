import { describe, expect, it } from "vitest";
import {
  JoinSessionInputSchema,
  PresentationDeckUpdateSchema,
  UpdateRaceInputSchema,
} from "../src/index.js";

describe("Update schemas only carry the fields that were sent", () => {
  it("does not fill race defaults into a partial update", () => {
    expect(UpdateRaceInputSchema.parse({ title: "New title" })).toEqual({
      title: "New title",
    });
  });

  it("does not fill deck defaults into a partial update", () => {
    expect(PresentationDeckUpdateSchema.parse({ title: "New title" })).toEqual({
      title: "New title",
    });
  });

  it("still validates the fields that are sent", () => {
    expect(
      UpdateRaceInputSchema.safeParse({ durationSeconds: 999 }).success,
    ).toBe(false);
    expect(
      PresentationDeckUpdateSchema.safeParse({ targetDurationMinutes: 0 })
        .success,
    ).toBe(false);
  });
});

describe("JoinSessionInputSchema.publicCode", () => {
  const join = (publicCode: string) =>
    JoinSessionInputSchema.safeParse({ publicCode, participantName: "Ana" });

  it("trims before checking the length", () => {
    const padded = join(" abc234 ");
    expect(padded.success && padded.data.publicCode).toBe("ABC234");
    expect(join(" abc12").success).toBe(false);
  });
});
