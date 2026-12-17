import { describe, expect, it } from "vitest";
import {
  ALL_MASCOT_PALETTES,
  ALL_MASCOT_SPECIES,
  CreateCustomMascotInputSchema,
  RaceConfigSchema,
  UpdateParticipantSelectionInputSchema,
} from "../src/index.js";

describe("RaceConfigSchema", () => {
  it("fills race defaults with the full mascot catalog", () => {
    const parsed = RaceConfigSchema.parse({ title: "  Copa  " });
    expect(parsed).toMatchObject({
      title: "Copa",
      themeId: "duck",
      trackId: "countryside",
      durationSeconds: 12,
      winnerCount: 1,
      selectionTimeoutSeconds: 30,
      allowDuplicateCombinations: true,
    });
    expect(parsed.allowedSpecies).toEqual(ALL_MASCOT_SPECIES);
    expect(parsed.allowedPalettes).toEqual(ALL_MASCOT_PALETTES);
  });

  it.each([
    ["title shorter than 2 after trim", { title: " A " }],
    ["race shorter than 5 seconds", { durationSeconds: 4 }],
    ["race longer than 60 seconds", { durationSeconds: 61 }],
    ["zero winners", { winnerCount: 0 }],
    ["more than 20 winners", { winnerCount: 21 }],
    ["selection timeout under 10 seconds", { selectionTimeoutSeconds: 9 }],
    ["selection timeout over 300 seconds", { selectionTimeoutSeconds: 301 }],
    ["empty allowed species", { allowedSpecies: [] }],
    ["unknown species", { allowedSpecies: ["dragon"] }],
    ["empty allowed palettes", { allowedPalettes: [] }],
  ])("rejects %s", (_label, overrides) => {
    expect(
      RaceConfigSchema.safeParse({ title: "Copa", ...overrides }).success,
    ).toBe(false);
  });
});

describe("CreateCustomMascotInputSchema", () => {
  const pngDataUrl = `data:image/png;base64,${"A".repeat(16)}`;

  it("accepts PNG and WebP data URLs and applies defaults", () => {
    const parsed = CreateCustomMascotInputSchema.parse({
      name: "  Mascote  ",
      mimeType: "image/png",
      imageDataUrl: pngDataUrl,
    });
    expect(parsed).toMatchObject({
      name: "Mascote",
      scale: 1,
      orientation: "right",
    });
    expect(
      CreateCustomMascotInputSchema.safeParse({
        name: "Mascote",
        mimeType: "image/webp",
        imageDataUrl: `data:image/webp;base64,${"A".repeat(16)}`,
      }).success,
    ).toBe(true);
  });

  it.each([
    [
      "JPEG data URL",
      { imageDataUrl: `data:image/jpeg;base64,${"A".repeat(16)}` },
    ],
    [
      "SVG data URL",
      { imageDataUrl: `data:image/svg+xml;base64,${"A".repeat(16)}` },
    ],
    ["remote URL", { imageDataUrl: "https://example.com/mascot.png" }],
    [
      "oversized image",
      { imageDataUrl: `data:image/png;base64,${"A".repeat(600_000)}` },
    ],
    ["scale below 0.5", { scale: 0.4 }],
    ["scale above 2", { scale: 2.1 }],
    ["unsupported MIME type", { mimeType: "image/gif" }],
  ])("rejects %s", (_label, overrides) => {
    expect(
      CreateCustomMascotInputSchema.safeParse({
        name: "Mascote",
        mimeType: "image/png",
        imageDataUrl: pngDataUrl,
        ...overrides,
      }).success,
    ).toBe(false);
  });
});

describe("UpdateParticipantSelectionInputSchema", () => {
  it("accepts partial selections and rejects unknown catalog ids", () => {
    expect(UpdateParticipantSelectionInputSchema.safeParse({}).success).toBe(
      true,
    );
    expect(
      UpdateParticipantSelectionInputSchema.safeParse({ ready: true }).success,
    ).toBe(true);
    expect(
      UpdateParticipantSelectionInputSchema.safeParse({ species: "dragon" })
        .success,
    ).toBe(false);
    expect(
      UpdateParticipantSelectionInputSchema.safeParse({ palette: "neon" })
        .success,
    ).toBe(false);
  });
});
