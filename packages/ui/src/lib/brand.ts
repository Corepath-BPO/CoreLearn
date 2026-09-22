/**
 * Turning one brand colour into a palette that still passes AA.
 *
 * An organisation gives us a single hex. Everything green in the interface has
 * to become that colour without any text-on-colour pair dropping below the
 * contrast floor — and a hex is not enough information to do that safely,
 * because the same colour needs different treatment as a button fill, as a
 * link, and as a tinted row.
 *
 * So nothing here trusts the input. Each derived token is searched for: the
 * lightness is walked away from the brand until the pair it belongs to clears
 * its threshold, and chroma is pulled back at each step to stay inside sRGB.
 * The result keeps the hue — which is what people recognise as "their colour"
 * — and gives up lightness, which is the part nobody remembers.
 *
 * The brand colour itself is used exactly as given for fills. A fill has no
 * contrast requirement of its own; what sits on it does, and that is derived.
 */

import {
  AA,
  clampChroma,
  contrastRatio,
  oklchToRgb,
  relativeLuminance,
  rgbToOklch,
  toHex,
  type Rgb,
} from "@corelearn/ui/lib/color";

/**
 * The surfaces a derived colour has to work against.
 *
 * Passed in rather than read from the stylesheet so this stays a pure
 * function, and so a dark theme can hand it different ones later.
 */
export type Surfaces = {
  background: string;
  card: string;
  muted: string;
};

/**
 * Mirrors the `:root` block in theme.css. The theme test asserts they match,
 * so this cannot drift without something going red.
 */
export const LIGHT_SURFACES: Surfaces = {
  background: "#f8f9f5",
  card: "#fcfdfa",
  muted: "#f1f3ec",
};

/**
 * Mirrors the `[data-theme="dark"]` block in theme.css, and guarded the same
 * way. Same three surfaces, because they answer the same three questions.
 */
export const DARK_SURFACES: Surfaces = {
  background: "#12150f",
  card: "#1a1e16",
  muted: "#222719",
};

/**
 * The palette theme.css already ships, also guarded by the theme test.
 *
 * An organisation that has not changed its colour gets the hand-built green
 * rather than a generated approximation of it. The generator is good, but a
 * designer picked those values and nudged them; regenerating them would make
 * the tokens in theme.css decorative, and the contrast test that reads them
 * would stop describing what anybody sees.
 */
export const DEFAULT_BRAND = "#7bc043";

export const SCALE_STEPS = [
  50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950,
] as const;
export type ScaleStep = (typeof SCALE_STEPS)[number];

export type BrandTokens = {
  primary: string;
  primaryForeground: string;
  primaryStrong: string;
  primarySoft: string;
  primarySoftForeground: string;
  ring: string;
  accent: string;
  accentForeground: string;
  scale: Record<ScaleStep, string>;
};

/**
 * The shape of the default green ramp, as ratios rather than values.
 *
 * Lightness is a fixed ladder because a ramp's job is to be evenly spaced;
 * chroma is a fraction of the brand's own, peaking at 500 and tapering both
 * ways, which is what makes the ends read as tints and shades of one colour
 * rather than as separate hues. Both columns are the default palette's own
 * numbers, divided through.
 */
const SCALE_SHAPE: { step: ScaleStep; lightness: number; chroma: number }[] = [
  { step: 50, lightness: 0.973, chroma: 0.151 },
  { step: 100, lightness: 0.936, chroma: 0.29 },
  { step: 200, lightness: 0.891, chroma: 0.482 },
  { step: 300, lightness: 0.843, chroma: 0.674 },
  { step: 400, lightness: 0.79, chroma: 0.859 },
  { step: 500, lightness: 0.7364, chroma: 1 },
  { step: 600, lightness: 0.6315, chroma: 0.868 },
  { step: 700, lightness: 0.5266, chroma: 0.737 },
  { step: 800, lightness: 0.448, chroma: 0.627 },
  { step: 900, lightness: 0.37, chroma: 0.523 },
  { step: 950, lightness: 0.3, chroma: 0.418 },
];

/** How far each search step moves. Fine enough that nobody sees the rounding. */
const STEP = 0.004;

/**
 * Which way to walk to get contrast against these surfaces.
 *
 * On a light page a readable brand colour is a darker one; on a dark page it
 * is a lighter one. Hard-coding "darker" was right while there was one theme
 * and silently wrong the moment there were two — the search would have walked
 * a green towards black looking for contrast against a near-black page, and
 * come back with the end of the ramp.
 */
function awayFrom(surfaces: readonly (Rgb | string)[]): -1 | 1 {
  const lightest = Math.max(...surfaces.map((surface) => relativeLuminance(surface)));
  // The midpoint of the WCAG luminance range rather than 0.5: a surface at
  // 0.18 is already dark enough that text on it has to be lighter.
  return lightest > 0.18 ? -1 : 1;
}

function oklchHex(lightness: number, chroma: number, hue: number): string {
  const safe = clampChroma(lightness, chroma, hue);
  return toHex(oklchToRgb(lightness, safe, hue));
}

/**
 * How much chroma a shade of the brand should carry at a given lightness.
 *
 * Proportional to the distance travelled, because that is what hand-built
 * ramps do: the default palette's 700 sits at 71% of 500's lightness and 74%
 * of its chroma. Holding chroma flat while darkening instead produces a
 * noticeably more saturated colour than a designer would have picked — for
 * the default green, the difference between a muted olive and a vivid one.
 */
function taperedChroma(
  lightness: number,
  from: number,
  chroma: number,
  hue: number,
): number {
  const travelled =
    lightness <= from
      ? from === 0
        ? 1
        : lightness / from
      : from === 1
        ? 1
        : (1 - lightness) / (1 - from);
  return clampChroma(lightness, chroma * Math.min(1, travelled), hue);
}

/**
 * Walks lightness away from `from` until the colour clears `target` against
 * every surface, and returns the first one that does.
 *
 * First, not best: the nearest passing colour is the one that still looks like
 * the brand. Walking all the way to black would pass every threshold and mean
 * nothing.
 */
function search(
  from: number,
  chroma: number,
  hue: number,
  against: readonly (Rgb | string)[],
  target: number,
  direction: -1 | 1,
): { lightness: number; chroma: number } {
  for (
    let lightness = from;
    direction < 0 ? lightness >= 0 : lightness <= 1;
    lightness += direction * STEP
  ) {
    const safe = taperedChroma(lightness, from, chroma, hue);
    // Measured on the rounded hex, not the float behind it. Eight bits per
    // channel is what actually ships, and a teal that passes at 4.502:1 in
    // full precision can land at 4.487:1 once it is written down.
    const rounded = toHex(oklchToRgb(lightness, safe, hue));
    if (against.every((surface) => contrastRatio(rounded, surface) >= target)) {
      return { lightness, chroma: safe };
    }
  }

  // Unreachable for any real surface — black and white bracket every
  // threshold between them — but the end of the ramp is the honest fallback.
  const lightness = direction < 0 ? 0 : 1;
  return { lightness, chroma: taperedChroma(lightness, from, chroma, hue) };
}

/**
 * What to put on top of the brand colour.
 *
 * Black or white, tinted very slightly towards the hue so a button does not
 * look like it was assembled from two unrelated palettes. Whichever side wins
 * is a property of the colour: dark text on a bright yellow, light text on a
 * navy. The untinted extreme is the fallback, because the maximum of black
 * and white against any colour is never below 4.58:1 — there is always an
 * answer, and this makes sure we return it.
 */
function foregroundFor(fill: Rgb, hue: number): string {
  const candidates = [
    oklchHex(0.18, 0.02, hue),
    oklchHex(0.98, 0.012, hue),
    "#000000",
    "#ffffff",
  ];

  let best = candidates[0] ?? "#000000";
  let bestRatio = 0;
  for (const candidate of candidates) {
    const ratio = contrastRatio(candidate, fill);
    // The first candidate to clear AA wins, so the tinted pair is preferred
    // over the flat one whenever it is good enough.
    if (ratio >= AA.normalText) return candidate;
    if (ratio > bestRatio) {
      best = candidate;
      bestRatio = ratio;
    }
  }
  return best;
}

/**
 * The whole brand family, derived from one hex.
 *
 * Every pair this produces is checked by brand.test.ts against the same
 * thresholds theme.test.ts holds the default palette to, over a spread of
 * inputs chosen to be awkward: pure yellow, near-white, near-black, grey.
 */
export function deriveBrandTokens(
  brandColor: string,
  surfaces: Surfaces = LIGHT_SURFACES,
): BrandTokens {
  const { lightness, chroma, hue } = rgbToOklch(brandColor);
  const fill = oklchToRgb(lightness, chroma, hue);

  // Text has to clear AA on the page and on cards. Card is the lighter of the
  // two, so it is the one that decides — but both are checked, because a dark
  // theme will reverse that and this should not quietly stop being true.
  const textSurfaces = [surfaces.background, surfaces.card];
  const textDirection = awayFrom(textSurfaces);
  const strong = search(
    lightness,
    chroma,
    hue,
    textSurfaces,
    AA.normalText,
    textDirection,
  );

  // The focus ring only needs 3:1, but it lands on sunken areas too. Reusing
  // the text colour where it already qualifies keeps the interface to one
  // brand accent instead of two that are nearly the same.
  const ringSurfaces = [surfaces.background, surfaces.card, surfaces.muted];
  const strongRgb = oklchToRgb(strong.lightness, strong.chroma, hue);
  const ring = ringSurfaces.every(
    (surface) => contrastRatio(strongRgb, surface) >= AA.nonText,
  )
    ? strong
    : search(
        strong.lightness,
        chroma,
        hue,
        ringSurfaces,
        AA.nonText,
        awayFrom(ringSurfaces),
      );

  /*
   * A tint that reads as "this row is selected" rather than as a block.
   *
   * It has to sit near the page it is drawn on, so it is placed a fixed step
   * away from the page's own lightness rather than at an absolute value:
   * 0.945 is where the light palette's --primary-soft sits, and the same
   * number on a dark page would be a white bar.
   */
  const pageLightness = rgbToOklch(surfaces.background).lightness;
  const softLightness =
    textDirection < 0
      ? Math.min(0.945, pageLightness - 0.03)
      : Math.max(0.2, pageLightness + 0.06);
  const softChroma = clampChroma(softLightness, Math.min(chroma, 0.055), hue);
  // Rounded before it is searched against, for the same reason the search
  // rounds: the tint that ships is the one the text has to clear.
  const soft = toHex(oklchToRgb(softLightness, softChroma, hue));
  const softForeground = search(
    softLightness,
    chroma,
    hue,
    [soft],
    AA.normalText,
    awayFrom([soft]),
  );

  const scale = {} as Record<ScaleStep, string>;
  for (const row of SCALE_SHAPE) {
    scale[row.step] = oklchHex(row.lightness, chroma * row.chroma, hue);
  }

  const softForegroundHex = oklchHex(
    softForeground.lightness,
    softForeground.chroma,
    hue,
  );

  return {
    primary: toHex(fill),
    primaryForeground: foregroundFor(fill, hue),
    primaryStrong: oklchHex(strong.lightness, strong.chroma, hue),
    primarySoft: soft,
    primarySoftForeground: softForegroundHex,
    ring: oklchHex(ring.lightness, ring.chroma, hue),
    // Accent is where shadcn puts hover and selected states; in this palette
    // it has always been the same tint as --primary-soft.
    accent: soft,
    accentForeground: softForegroundHex,
    scale,
  };
}

/** The tokens as `--name: value` pairs, ready for a style attribute or a rule. */
export function brandTokenEntries(tokens: BrandTokens): [string, string][] {
  return [
    ["--primary", tokens.primary],
    ["--primary-foreground", tokens.primaryForeground],
    ["--primary-strong", tokens.primaryStrong],
    ["--primary-soft", tokens.primarySoft],
    ["--primary-soft-foreground", tokens.primarySoftForeground],
    ["--ring", tokens.ring],
    ["--accent", tokens.accent],
    ["--accent-foreground", tokens.accentForeground],
    ...SCALE_STEPS.map((step): [string, string] => [
      `--primary-${String(step)}`,
      tokens.scale[step],
    ]),
  ];
}
