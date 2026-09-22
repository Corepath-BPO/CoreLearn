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

/** OKLCH -> linear-light sRGB, un-clamped, so out-of-gamut values stay visible. */
function oklchToLinear(lightness: number, chroma: number, hue: number): Rgb {
  const hueRadians = (hue * Math.PI) / 180;
  const a = chroma * Math.cos(hueRadians);
  const b = chroma * Math.sin(hueRadians);

  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;

  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** OKLCH -> sRGB. Values outside the sRGB gamut are clamped. */
export function oklchToRgb(lightness: number, chroma: number, hue: number): Rgb {
  const [r, g, bb] = oklchToLinear(lightness, chroma, hue).map((c) =>
    Math.min(1, Math.max(0, linearToSrgb(c))),
  );
  return [r ?? 0, g ?? 0, bb ?? 0];
}

/**
 * Whether an OKLCH triple survives the trip to sRGB without being clamped.
 *
 * A tolerance because the matrices above are approximations: a colour a
 * ten-thousandth outside the cube is in the gamut for every purpose that
 * matters, and treating it as outside makes `clampChroma` hunt for nothing.
 */
export function inSrgbGamut(lightness: number, chroma: number, hue: number): boolean {
  return oklchToLinear(lightness, chroma, hue).every(
    (channel) => channel >= -0.0001 && channel <= 1.0001,
  );
}

/**
 * The most chroma this lightness and hue can carry before sRGB clips it.
 *
 * Reducing chroma rather than accepting the clamp matters because clipping
 * moves a colour unpredictably — it can shift the hue and the luminance at
 * once, which is no way to build a ramp. Bisection, because the gamut boundary
 * is a smooth surface in chroma for a fixed lightness and hue.
 */
export function clampChroma(lightness: number, chroma: number, hue: number): number {
  if (inSrgbGamut(lightness, chroma, hue)) return chroma;

  let low = 0;
  let high = chroma;
  for (let i = 0; i < 24; i += 1) {
    const mid = (low + high) / 2;
    if (inSrgbGamut(lightness, mid, hue)) low = mid;
    else high = mid;
  }
  return low;
}

/** sRGB -> OKLCH, the polar form of OKLab. Hue is in degrees, 0–360. */
export function rgbToOklch(color: Rgb | string): {
  lightness: number;
  chroma: number;
  hue: number;
} {
  const [lightness, a, b] = rgbToOklab(color);
  const chroma = Math.hypot(a, b);
  // A grey has no hue to speak of; 0 keeps it out of the arithmetic rather
  // than letting floating-point noise pick one.
  const hue = chroma < 1e-6 ? 0 : ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  return { lightness, chroma, hue };
}

/** `#rrggbb`, lower case. */
export function toHex(color: Rgb | string): string {
  const rgb = typeof color === "string" ? parseColor(color) : color;
  return (
    "#" +
    rgb
      .map((channel) =>
        Math.round(Math.min(1, Math.max(0, channel)) * 255)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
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
