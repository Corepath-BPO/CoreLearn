/**
 * Colour maths for the design system.
 *
 * The theme mixes hex (the named semantic tokens from the brief) and OKLCH
 * (the generated primary scale), so anything that checks contrast has to
 * understand both. Used by the theme contrast test.
 */

export type Rgb = readonly [number, number, number];

const HEX_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const OKLCH_PATTERN =
  /^oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*[\d.]+%?)?\s*\)$/i;

function srgbToLinear(channel: number): number {
  return channel <= 0.04045 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
}

function linearToSrgb(channel: number): number {
  return channel <= 0.0031308
    ? channel * 12.92
    : 1.055 * Math.pow(channel, 1 / 2.4) - 0.055;
}

function parseHex(value: string): Rgb {
  let hex = value.slice(1);
  if (hex.length === 3 || hex.length === 4) {
    hex = [...hex]
      .slice(0, 3)
      .map((c) => c + c)
      .join("");
  }
  const r = Number.parseInt(hex.slice(0, 2), 16) / 255;
  const g = Number.parseInt(hex.slice(2, 4), 16) / 255;
  const b = Number.parseInt(hex.slice(4, 6), 16) / 255;
  return [r, g, b];
}

/** OKLCH -> sRGB. Values outside the sRGB gamut are clamped. */
export function oklchToRgb(lightness: number, chroma: number, hue: number): Rgb {
  const hueRadians = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(hueRadians);
  const b = chroma * Math.sin(hueRadians);

  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;

  const linear: Rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];

  const [r, g, bb] = linear.map((c) => Math.min(1, Math.max(0, linearToSrgb(c))));
  return [r ?? 0, g ?? 0, bb ?? 0];
}

/** Accepts `#rgb`, `#rrggbb` (with optional alpha, which is ignored) or `oklch(L C H)`. */
export function parseColor(value: string): Rgb {
  const trimmed = value.trim();

  if (HEX_PATTERN.test(trimmed)) return parseHex(trimmed);

  const oklch = OKLCH_PATTERN.exec(trimmed);
  if (oklch) {
    const [, rawL, rawC, rawH] = oklch;
    const lightness = rawL?.endsWith("%")
      ? Number.parseFloat(rawL) / 100
      : Number.parseFloat(rawL ?? "0");
    return oklchToRgb(
      lightness,
      Number.parseFloat(rawC ?? "0"),
      Number.parseFloat(rawH ?? "0"),
    );
  }

  throw new Error(`Unsupported colour value: "${value}"`);
}

/** sRGB -> OKLab. */
export function rgbToOklab(color: Rgb | string): Rgb {
  const [r, g, b] = (typeof color === "string" ? parseColor(color) : color).map(
    srgbToLinear,
  ) as unknown as Rgb;

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/**
 * Perceptual distance in OKLab. Useful for "can a viewer tell these two chart
 * series apart", which contrast ratio does not answer — two colours can have
 * near-identical luminance and still be obviously different.
 */
export function oklabDistance(a: Rgb | string, b: Rgb | string): number {
  const [l1, a1, b1] = rgbToOklab(a);
  const [l2, a2, b2] = rgbToOklab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** WCAG 2.x relative luminance. */
export function relativeLuminance(color: Rgb | string): number {
  const [r, g, b] = typeof color === "string" ? parseColor(color) : color;
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

/** WCAG 2.x contrast ratio, always >= 1. */
export function contrastRatio(a: Rgb | string, b: Rgb | string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

/** WCAG 2.2 AA thresholds. */
export const AA = {
  /** Body text below 18.66px bold / 24px regular. */
  normalText: 4.5,
  /** Large text, at or above 18.66px bold / 24px regular. */
  largeText: 3,
  /** SC 1.4.11: UI component boundaries, states and focus indicators. */
  nonText: 3,
} as const;
