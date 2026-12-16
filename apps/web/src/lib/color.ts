export interface HslColor {
  h: number;
  s: number;
  l: number;
}

export function parseHsl(value: string): HslColor {
  const match = value.match(/[\d.]+/g);
  if (!match || match.length < 3) {
    throw new Error(`Invalid HSL color: ${value}`);
  }
  return {
    h: Number(match[0]),
    s: Number(match[1]),
    l: Number(match[2]),
  };
}

export function formatHsl({ h, s, l }: HslColor): string {
  const round = (n: number) => Math.round(n * 10) / 10;
  return `${round(h)} ${round(s)}% ${round(l)}%`;
}

export function hslToRgb(hsl: string): [number, number, number] {
  const { h, s, l } = parseHsl(hsl);
  const saturation = s / 100;
  const lightness = l / 100;
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = chroma * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = lightness - chroma / 2;
  const hue = ((h % 360) + 360) % 360;
  const [red, green, blue] =
    hue < 60
      ? [chroma, x, 0]
      : hue < 120
        ? [x, chroma, 0]
        : hue < 180
          ? [0, chroma, x]
          : hue < 240
            ? [0, x, chroma]
            : hue < 300
              ? [x, 0, chroma]
              : [chroma, 0, x];
  return [red + m, green + m, blue + m];
}

export function relativeLuminance(hsl: string): number {
  return hslToRgb(hsl)
    .map((channel) =>
      channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
    )
    .reduce(
      (sum, channel, index) =>
        sum + channel * ([0.2126, 0.7152, 0.0722][index] ?? 0),
      0,
    );
}

export function contrastRatio(first: string, second: string): number {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  return (
    (Math.max(firstLuminance, secondLuminance) + 0.05) /
    (Math.min(firstLuminance, secondLuminance) + 0.05)
  );
}

/**
 * Returns the closest HSL color sharing hue/saturation that meets a minimum
 * contrast ratio against every supplied background.
 */
export function ensureContrast(
  base: HslColor,
  backgrounds: readonly string[],
  minRatio: number,
  direction: "darker" | "lighter",
): HslColor {
  const meets = (candidate: HslColor) =>
    backgrounds.every(
      (background) =>
        contrastRatio(formatHsl(candidate), background) >= minRatio,
    );
  if (meets(base)) return base;
  const step = 0.5;
  let lightness = base.l;
  for (let i = 0; i < 200; i += 1) {
    lightness += direction === "darker" ? -step : step;
    if (lightness < 0 || lightness > 100) break;
    const candidate = { ...base, l: lightness };
    if (meets(candidate)) return candidate;
  }
  return direction === "darker" ? { ...base, l: 15 } : { ...base, l: 95 };
}
