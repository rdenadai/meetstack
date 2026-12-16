import { describe, expect, it } from "vitest";
import { getSettingsPaginationRange } from "../src/components/settings/SettingsPrimitives.js";

describe("settings pagination range", () => {
  it("returns the first full page range", () => {
    expect(getSettingsPaginationRange(1, 3, 25, 10)).toEqual({
      safePage: 1,
      safeTotalPages: 3,
      start: 1,
      end: 10,
    });
  });

  it("returns a middle page range", () => {
    expect(getSettingsPaginationRange(2, 3, 25, 10)).toEqual({
      safePage: 2,
      safeTotalPages: 3,
      start: 11,
      end: 20,
    });
  });

  it("caps the last partial page at the total", () => {
    expect(getSettingsPaginationRange(3, 3, 25, 10)).toEqual({
      safePage: 3,
      safeTotalPages: 3,
      start: 21,
      end: 25,
    });
  });

  it("handles a single page", () => {
    expect(getSettingsPaginationRange(1, 1, 7, 10)).toEqual({
      safePage: 1,
      safeTotalPages: 1,
      start: 1,
      end: 7,
    });
  });

  it("returns a zero range for an empty list", () => {
    expect(getSettingsPaginationRange(1, 1, 0, 10)).toEqual({
      safePage: 1,
      safeTotalPages: 1,
      start: 0,
      end: 0,
    });
  });
});
