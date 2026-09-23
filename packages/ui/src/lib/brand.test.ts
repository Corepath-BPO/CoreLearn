// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  brandTokenEntries,
  DARK_SURFACES,
  deriveBrandTokens,
  LIGHT_SURFACES,
  SCALE_STEPS,
} from "./brand";
import { AA, contrastRatio, rgbToOklch } from "./color";

/**
 * The palette an organisation gets is generated, so the guarantee has to be
 * generated too.
 *
 * theme.test.ts checks the one palette we wrote by hand. This checks every
 * palette we might ever produce, over inputs chosen to be awkward rather than
 * representative: a yellow so light that legible text has to be almost brown,
 * a navy so dark the ramp runs out of room, a grey with no hue at all, and
 * both ends of the lightness range.
 */

const BRANDS = [
  ["#7bc043", "the default green"],
  ["#2f7fb8", "a mid blue"],
  ["#d04339", "a red"],
  ["#ffff00", "pure yellow — the hardest case for text"],
  ["#00ff00", "pure green"],
  ["#0000ff", "pure blue — the hardest case for a fill"],
  ["#000080", "navy"],
  ["#111111", "nearly black"],
  ["#fefefe", "nearly white"],
  ["#808080", "a grey, with no hue to preserve"],
  ["#ff00ff", "magenta"],
  ["#8c6bc8", "a purple"],
  ["#f2b33d", "the reward gold"],
  ["#3aa6a0", "a teal"],
] as const;

/**
 * Every promise, on both themes.
 *
 * The derivation used to walk one way — darker — because there was one theme
 * and it was light. On a near-black page that is the wrong way entirely, so
 * the surfaces now decide the direction, and the only way to know they decide
 * it correctly is to ask for the same guarantees against both sets.
 */
const THEMES = [
  ["light", LIGHT_SURFACES],
  ["dark", DARK_SURFACES],
] as const;

describe.each(THEMES)("on a %s page", (_theme, surfaces) => {
  describe.each(BRANDS)("%s (%s)", (brand) => {
    const tokens = deriveBrandTokens(brand, surfaces);

    it("uses the brand colour itself for fills", () => {
      expect(tokens.primary).toBe(brand.toLowerCase());
    });

    it("puts legible text on the fill", () => {
      const ratio = contrastRatio(tokens.primaryForeground, tokens.primary);
      expect(
        ratio,
        `${tokens.primaryForeground} on ${tokens.primary} is ${ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(AA.normalText);
    });

    it.each([
      ["background", surfaces.background],
      ["card", surfaces.card],
    ])("makes brand text readable on the %s", (_name, surface) => {
      const ratio = contrastRatio(tokens.primaryStrong, surface);
      expect(
        ratio,
        `${tokens.primaryStrong} on ${surface} is ${ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(AA.normalText);
    });

    it.each([
      ["background", surfaces.background],
      ["card", surfaces.card],
      ["muted", surfaces.muted],
    ])("keeps the focus ring visible on the %s", (_name, surface) => {
      // SC 1.4.11: a focus indicator has to be visible against every surface it
      // can land on, not only the page background.
      const ratio = contrastRatio(tokens.ring, surface);
      expect(
        ratio,
        `${tokens.ring} on ${surface} is ${ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(AA.nonText);
    });

    it("puts legible text on the soft tint", () => {
      const ratio = contrastRatio(tokens.primarySoftForeground, tokens.primarySoft);
      expect(
        ratio,
        `${tokens.primarySoftForeground} on ${tokens.primarySoft} is ${ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(AA.normalText);
    });

    /**
     * A tint you cannot see is not a tint. Selected rows and highlighted blocks
     * are identified by this fill alone, so it has to be distinguishable from
     * the surfaces it sits on — not to 3:1, which would make it a dark block,
     * but enough that the eye catches the edge.
     */
    it("makes the soft tint visible against the page and cards", () => {
      for (const surface of [surfaces.background, surfaces.card]) {
        const ratio = contrastRatio(tokens.primarySoft, surface);
        expect(
          ratio,
          `${tokens.primarySoft} on ${surface} is only ${ratio.toFixed(3)}:1`,
        ).toBeGreaterThan(1.02);
      }
    });

    it("keeps the brand's hue in every derived colour", () => {
      const wanted = rgbToOklch(brand);
      // A grey has no hue to keep, and nothing derived from it should invent one.
      if (wanted.chroma < 0.02) return;

      for (const derived of [tokens.primaryStrong, tokens.primarySoft, tokens.ring]) {
        const actual = rgbToOklch(derived);
        const apart = Math.abs(((actual.hue - wanted.hue + 540) % 360) - 180);
        expect(
          apart,
          `${derived} is ${apart.toFixed(1)}° off the brand hue`,
        ).toBeLessThan(12);
      }
    });

    it("builds a ramp that gets darker at every step", () => {
      const lightness = SCALE_STEPS.map(
        (step) => rgbToOklch(tokens.scale[step]).lightness,
      );
      for (let i = 1; i < lightness.length; i += 1) {
        expect(
          lightness[i],
          `step ${String(SCALE_STEPS[i])} is not darker than ${String(SCALE_STEPS[i - 1])}`,
        ).toBeLessThan(lightness[i - 1]!);
      }
    });
  });
});

describe("the derivation itself", () => {
  it("is stable: the same hex always gives the same palette", () => {
    expect(deriveBrandTokens("#2f7fb8")).toEqual(deriveBrandTokens("#2f7fb8"));
  });

  it("does not care about the case of the hex", () => {
    expect(deriveBrandTokens("#2F7FB8")).toEqual(deriveBrandTokens("#2f7fb8"));
  });

  it("emits every token the theme declares, and nothing else", () => {
    const names = brandTokenEntries(deriveBrandTokens("#7bc043")).map(([name]) => name);
    expect(names).toEqual([
      "--primary",
      "--primary-foreground",
      "--primary-strong",
      "--primary-soft",
      "--primary-soft-foreground",
      "--ring",
      "--accent",
      "--accent-foreground",
      ...SCALE_STEPS.map((step) => `--primary-${String(step)}`),
    ]);
    expect(names.every((name) => /^--[a-z0-9-]+$/.test(name))).toBe(true);
  });

  /**
   * The default green is the palette a designer chose by hand, so the
   * generator landing near it is the closest thing to a sanity check there is.
   * Near, not equal: the hand-picked values were nudged for taste.
   */
  it("lands close to the hand-picked palette for the default green", () => {
    const tokens = deriveBrandTokens("#7bc043");
    expect(tokens.primary).toBe("#7bc043");

    // Light explicitly: the hand-picked value it is compared against is the
    // light palette's, and there is no dark one to be near.
    const strong = contrastRatio(tokens.primaryStrong, LIGHT_SURFACES.background);
    const handPicked = contrastRatio("#4a7a25", LIGHT_SURFACES.background);
    expect(Math.abs(strong - handPicked)).toBeLessThan(0.6);
  });
});
