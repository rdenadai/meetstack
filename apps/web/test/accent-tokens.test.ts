import { describe, expect, it } from "vitest";
import { ACCENT_COLOR_VALUES } from "@meetstack/contracts";
import {
  ACCENT_COLOR_LABELS,
  ACCENT_TOKENS,
  getAccentCssVariables,
  getPreviewThemeCssVariables,
  getSwatchPresentation,
  THEME_SURFACE_TOKENS,
} from "../src/lib/accent-tokens.js";

function hslToRgb(value: string): [number, number, number] {
  const [h, s, l] = value.match(/[\d.]+/g)!.map(Number);
  const saturation = s / 100;
  const lightness = l / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lightness - chroma / 2;
  const [red, green, blue] =
    h < 60
      ? [chroma, x, 0]
      : h < 120
        ? [x, chroma, 0]
        : h < 180
          ? [0, chroma, x]
          : h < 240
            ? [0, x, chroma]
            : h < 300
              ? [x, 0, chroma]
              : [chroma, 0, x];
  return [red + m, green + m, blue + m];
}

function luminance(value: string): number {
  return hslToRgb(value)
    .map((channel) =>
      channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
    )
    .reduce(
      (sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index],
      0,
    );
}

function contrastRatio(first: string, second: string): number {
  const firstLuminance = luminance(first);
  const secondLuminance = luminance(second);
  return (
    (Math.max(firstLuminance, secondLuminance) + 0.05) /
    (Math.min(firstLuminance, secondLuminance) + 0.05)
  );
}

describe("accent token experience", () => {
  it("keeps labels and token entries aligned with all fifteen contract colors", () => {
    expect(ACCENT_COLOR_VALUES).toHaveLength(15);
    for (const color of ACCENT_COLOR_VALUES) {
      expect(ACCENT_TOKENS[color]).toBeDefined();
      expect(ACCENT_COLOR_LABELS[color]).toMatchObject({
        key: expect.any(String),
        pt: expect.any(String),
        en: expect.any(String),
      });
    }
  });

  it("meets WCAG AA for primary text in both themes", () => {
    for (const color of ACCENT_COLOR_VALUES) {
      for (const theme of ["light", "dark"] as const) {
        const variables = getAccentCssVariables(color, theme);
        expect(
          contrastRatio(
            variables["--primary"],
            variables["--primary-foreground"],
          ),
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("combines the selected surface and accent variables for previews", () => {
    for (const theme of ["light", "dark"] as const) {
      const preview = getPreviewThemeCssVariables("#356c58", theme) as Record<
        string,
        string
      >;
      expect(preview).toMatchObject(THEME_SURFACE_TOKENS[theme]);
      expect(preview["--primary"]).toBe(
        getAccentCssVariables("#356c58", theme)["--primary"],
      );
      expect(preview["--color-accent"]).toBe("#356c58");
    }
  });

  it("uses the same theme-aware foreground and ring for swatches", () => {
    for (const color of ACCENT_COLOR_VALUES) {
      for (const theme of ["light", "dark"] as const) {
        const presentation = getSwatchPresentation(color, theme);
        expect(presentation.fill).toMatch(/^hsl\(/);
        expect(presentation.foreground).toMatch(/^hsl\(/);
        expect(presentation.ring).toBe(presentation.fill);
        expect(
          contrastRatio(
            presentation.fill.slice(4, -1),
            presentation.foreground.slice(4, -1),
          ),
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
