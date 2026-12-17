import { describe, expect, it } from "vitest";
import {
  ALL_MASCOT_PALETTES,
  ALL_MASCOT_SPECIES,
  type RaceSessionStatus,
} from "@meetstack/contracts";
import {
  computeTimelineSnapshot,
  interpolateRacerProgress,
} from "../src/engine/race-timeline.js";
import { computeTrackLayout } from "../src/engine/track-engine.js";
import {
  assignMascotForLane,
  MASCOT_CATALOG,
  PALETTE_PRESETS,
  speciesFromLegacyTheme,
} from "../src/engine/mascot-registry.js";

const START = "2026-11-25T14:00:00.000Z";
const START_MS = Date.parse(START);
// Speed profiles produced by the service for winner and non-winner lanes.
const WINNER_PROFILE = [0.95, 1.02, 1.08, 1.15];
const LOSER_PROFILE = [0.9, 0.97, 0.88, 0.86];

describe("computeTimelineSnapshot", () => {
  it.each<[RaceSessionStatus, string, number]>([
    ["lobby", "LOBBY", 0],
    ["locked", "PREPARING", 0],
    ["revealed", "RESULTS", 1],
    ["finished", "RESULTS", 1],
  ])("maps %s to %s", (status, phase, tNorm) => {
    expect(computeTimelineSnapshot(status, START, null, 10, START_MS)).toEqual({
      phase,
      tNorm,
      countdownSeconds: 0,
    });
  });

  it("rounds the countdown up and never shows less than 1 second", () => {
    const endsAt = new Date(START_MS + 2_100).toISOString();
    expect(
      computeTimelineSnapshot("countdown", null, endsAt, 10, START_MS)
        .countdownSeconds,
    ).toBe(3);
    expect(
      computeTimelineSnapshot("countdown", null, endsAt, 10, START_MS + 5_000)
        .countdownSeconds,
    ).toBe(1);
    expect(
      computeTimelineSnapshot("countdown", null, null, 10, START_MS)
        .countdownSeconds,
    ).toBe(1);
  });

  it.each([
    [0, "RACING", 0],
    [7_100, "RACING", 0.71],
    [7_200, "FINAL_STRETCH", 0.72],
    [9_399, "FINAL_STRETCH", 0.9399],
    [9_400, "FINISHING", 0.94],
    [30_000, "FINISHING", 1],
  ])("at +%ims of a 10s race is in %s", (elapsedMs, phase, tNorm) => {
    const snap = computeTimelineSnapshot(
      "racing",
      START,
      null,
      10,
      START_MS + elapsedMs,
    );
    expect(snap.phase).toBe(phase);
    expect(snap.tNorm).toBeCloseTo(tNorm, 6);
  });

  it("clamps progress before the start and treats a missing start as now", () => {
    expect(
      computeTimelineSnapshot("racing", START, null, 10, START_MS - 5_000)
        .tNorm,
    ).toBe(0);
    expect(
      computeTimelineSnapshot("racing", null, null, 10, START_MS).tNorm,
    ).toBe(0);
  });

  it("uses a minimum race duration of 1 second", () => {
    expect(
      computeTimelineSnapshot("racing", START, null, 0, START_MS + 500).tNorm,
    ).toBe(0.5);
  });
});

describe("interpolateRacerProgress", () => {
  it("starts every racer at 0", () => {
    expect(interpolateRacerProgress(WINNER_PROFILE, 0)).toBe(0);
    expect(interpolateRacerProgress(LOSER_PROFILE, -1)).toBe(0);
  });

  it("puts only the winner on the finish line at the end", () => {
    expect(interpolateRacerProgress(WINNER_PROFILE, 1)).toBe(1);
    expect(interpolateRacerProgress(LOSER_PROFILE, 1)).toBeLessThanOrEqual(
      0.94,
    );
  });

  it("keeps losers short of the line and behind the winner during the race", () => {
    for (let t = 0.05; t < 1; t += 0.05) {
      const winner = interpolateRacerProgress(WINNER_PROFILE, t);
      const loser = interpolateRacerProgress(LOSER_PROFILE, t);
      expect(loser).toBeLessThanOrEqual(0.93);
      expect(winner).toBeLessThanOrEqual(1);
      expect(winner).toBeGreaterThan(loser);
    }
  });

  it("is monotonic over time for a given profile", () => {
    let previous = 0;
    for (let t = 0; t <= 1.0001; t += 0.01) {
      const value = interpolateRacerProgress(WINNER_PROFILE, t);
      expect(value).toBeGreaterThanOrEqual(previous);
      previous = value;
    }
  });

  it("falls back to a neutral profile when none is provided", () => {
    expect(interpolateRacerProgress([], 0.5)).toBeCloseTo(0.5 * 0.91, 6);
    expect(interpolateRacerProgress([], 1)).toBe(0.94);
  });
});

describe("computeTrackLayout", () => {
  it("clamps the lane count between 1 and 24", () => {
    expect(computeTrackLayout(0).laneCount).toBe(1);
    expect(computeTrackLayout(-3).laneCount).toBe(1);
    expect(computeTrackLayout(500).laneCount).toBe(24);
  });

  it.each([
    [4, 1.9, 1.95, 34],
    [5, 1.4, 1.6, 28],
    [10, 1.4, 1.6, 28],
    [11, 1.02, 1.28, 23],
  ])(
    "uses the size tier for %i racers",
    (count, laneSpacing, mascotScale, baseZoom) => {
      expect(computeTrackLayout(count)).toMatchObject({
        laneSpacing,
        mascotScale,
        baseZoom,
      });
    },
  );

  it("keeps a minimum track height and a fixed track length", () => {
    expect(computeTrackLayout(1).trackHeight).toBe(4.8);
    expect(computeTrackLayout(24).trackHeight).toBeCloseTo(24 * 1.02 + 1.4, 6);
    const layout = computeTrackLayout(8);
    expect(layout.trackLength).toBe(layout.finishX - layout.startX);
  });
});

describe("mascot registry", () => {
  it("covers every species and palette declared in the contracts", () => {
    expect(Object.keys(MASCOT_CATALOG).sort()).toEqual(
      [...ALL_MASCOT_SPECIES].sort(),
    );
    expect(Object.keys(PALETTE_PRESETS).sort()).toEqual(
      [...ALL_MASCOT_PALETTES].sort(),
    );
  });

  it.each([
    ["capybara", "capybara"],
    ["penguin", "penguin"],
    ["robot", "robot"],
    ["space", "ghost"],
    ["retro", "frog"],
    ["duck", "duck"],
  ] as const)("maps legacy theme %s to %s", (theme, species) => {
    expect(speciesFromLegacyTheme(theme)).toBe(species);
  });

  it("keeps the default species in single mode while cycling palettes", () => {
    const lanes = Array.from(
      { length: ALL_MASCOT_PALETTES.length + 1 },
      (_, i) => assignMascotForLane(i, "single", "penguin", "gold"),
    );
    expect(new Set(lanes.map((l) => l.species))).toEqual(new Set(["penguin"]));
    expect(new Set(lanes.map((l) => l.palette)).size).toBe(
      ALL_MASCOT_PALETTES.length,
    );
    expect(lanes.at(-1)).toEqual(lanes[0]);
  });

  it("gives each lane a different species in varied mode until the catalog wraps", () => {
    const count = Object.keys(MASCOT_CATALOG).length;
    const species = Array.from(
      { length: count },
      (_, i) => assignMascotForLane(i, "varied", "duck", "original").species,
    );
    expect(new Set(species).size).toBe(count);
    expect(
      assignMascotForLane(count, "varied", "duck", "original").species,
    ).toBe(species[0]);
  });
});
