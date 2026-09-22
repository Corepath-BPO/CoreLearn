// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { DEFAULT_BRAND, LIGHT_SURFACES } from "../lib/brand";
import { AA, contrastRatio, oklabDistance, parseColor } from "../lib/color";

/**
 * The palette is data, so it gets tested like data.
 *
 * This is the guard that stops a token change from quietly breaking
 * accessibility: it reads theme.css itself rather than a copy of the values,
 * so there is nothing to keep in sync.
 */

const THEME = readFileSync(
  fileURLToPath(new URL("./theme.css", import.meta.url)),
  "utf8",
);

/**
 * Comments can contain things that look like declarations — a comment ending
 * in `--background:` will otherwise swallow the next real declaration as its
 * value — so they are removed before anything is parsed.
 */
function stripComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "");
}

/** Every `--token: value;` declared in the `:root` block. */
function readRootTokens(css: string): Map<string, string> {
  const rootBlock = /:root\s*\{([\s\S]*?)\n\}/.exec(stripComments(css));
  if (!rootBlock?.[1]) throw new Error("No :root block found in theme.css");

  const tokens = new Map<string, string>();
  const declaration = /--([\w-]+)\s*:\s*([^;]+);/g;
  let match: RegExpExecArray | null;
  while ((match = declaration.exec(rootBlock[1])) !== null) {
    const [, name, value] = match;
    if (name && value) tokens.set(name, value.trim());
  }
  return tokens;
}

const tokens = readRootTokens(THEME);

function color(name: string): string {
  const value = tokens.get(name);
  if (!value) throw new Error(`Token --${name} is not declared in theme.css`);
  return value;
}

/**
 * Every foreground/background pair the UI actually puts together, with the
 * threshold each one has to clear and why it exists.
 */
const PAIRS = [
  ["foreground", "background", AA.normalText, "body text"],
  ["foreground", "card", AA.normalText, "text on cards"],
  ["muted-foreground", "background", AA.normalText, "secondary text"],
  ["muted-foreground", "card", AA.normalText, "secondary text on cards"],
  ["muted-foreground", "muted", AA.normalText, "secondary text on sunken areas"],
  ["primary-foreground", "primary", AA.normalText, "text on primary buttons"],
  ["primary-strong", "background", AA.normalText, "links and green text"],
  ["primary-strong", "card", AA.normalText, "links on cards"],
  ["primary-soft-foreground", "primary-soft", AA.normalText, "selected rows"],
  ["secondary-foreground", "secondary", AA.normalText, "secondary buttons"],
  ["accent-foreground", "accent", AA.normalText, "accented surfaces"],
  ["reward-foreground", "reward", AA.normalText, "points, badges, streaks"],
  ["warning-foreground", "warning-soft", AA.normalText, "due soon"],
  ["destructive-foreground", "destructive", AA.normalText, "destructive buttons"],
  ["info-foreground", "info-soft", AA.normalText, "informational notices"],
  ["card-foreground", "card", AA.normalText, "card body text"],
  ["popover-foreground", "popover", AA.normalText, "popover text"],
  // SC 1.4.11 — a field's border is the only thing identifying it as a
  // control, and the focus indicator has to be visible against every surface
  // it can land on, not just the page background.
  ["input", "background", AA.nonText, "form field boundary on the page"],
  ["input", "card", AA.nonText, "form field boundary on cards"],
  ["ring", "background", AA.nonText, "focus ring on the page"],
  ["ring", "card", AA.nonText, "focus ring on cards"],
  ["ring", "muted", AA.nonText, "focus ring on sunken areas"],
] as const;

describe("token contrast", () => {
  it.each(PAIRS)("--%s on --%s clears %s:1 (%s)", (foreground, background, threshold) => {
    const ratio = contrastRatio(color(foreground), color(background));
    expect(
      ratio,
      `--${foreground} on --${background} is ${ratio.toFixed(2)}:1, needs ${String(threshold)}:1`,
    ).toBeGreaterThanOrEqual(threshold);
  });

  it("white text on --primary still fails, so nothing starts using it", () => {
    // Documented in the brief and load-bearing: green buttons take dark text.
    expect(contrastRatio("#ffffff", color("primary"))).toBeLessThan(AA.normalText);
  });

  /**
   * Chart fills are not held to 3:1. SC 1.4.11 covers graphics you need to
   * understand the content, and CoreLearn charts always carry a legend or
   * direct labels — colour is never the only signal. What does matter is that
   * no series is invisible, and that no two series read as the same colour.
   */
  it("keeps every chart colour visible against the card", () => {
    for (const n of [1, 2, 3, 4, 5]) {
      const ratio = contrastRatio(color(`chart-${String(n)}`), color("card"));
      expect(
        ratio,
        `--chart-${String(n)} on --card is ${ratio.toFixed(2)}:1`,
      ).toBeGreaterThan(1.5);
    }
  });

  it("keeps every pair of chart series perceptually distinct", () => {
    const series = [1, 2, 3, 4, 5].map((n) => ({
      name: `chart-${String(n)}`,
      value: color(`chart-${String(n)}`),
    }));

    for (let i = 0; i < series.length; i += 1) {
      for (let j = i + 1; j < series.length; j += 1) {
        const a = series[i]!;
        const b = series[j]!;
        const distance = oklabDistance(a.value, b.value);
        expect(
          distance,
          `--${a.name} and --${b.name} are only ${distance.toFixed(3)} apart in OKLab`,
        ).toBeGreaterThan(0.1);
      }
    }
  });
});

describe("primary scale", () => {
  const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
  const parsed = STEPS.map((step) => ({
    step,
    value: color(`primary-${String(step)}`),
    rgb: parseColor(color(`primary-${String(step)}`)),
  }));

  it("declares every step", () => {
    expect(parsed).toHaveLength(11);
  });

  it("is anchored on the two brand greens", () => {
    const toHex = (rgb: readonly number[]) =>
      "#" +
      rgb
        .map((v) =>
          Math.round(v * 255)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");

    expect(toHex(parsed[5]!.rgb)).toBe("#7bc043");
    expect(toHex(parsed[7]!.rgb)).toBe("#4a7a25");
  });

  it("gets darker at every step", () => {
    const lightness = parsed.map((p) => {
      const match = /oklch\(([\d.]+)/.exec(p.value);
      return Number.parseFloat(match?.[1] ?? "0");
    });
    for (let i = 1; i < lightness.length; i += 1) {
      expect(
        lightness[i],
        `step ${String(STEPS[i])} is not darker than ${String(STEPS[i - 1])}`,
      ).toBeLessThan(lightness[i - 1]!);
    }
  });

  it("peaks in chroma at 500 and tapers to both ends", () => {
    const chroma = parsed.map((p) => {
      const match = /oklch\([\d.]+\s+([\d.]+)/.exec(p.value);
      return Number.parseFloat(match?.[1] ?? "0");
    });
    const peak = chroma.indexOf(Math.max(...chroma));
    expect(STEPS[peak]).toBe(500);
    for (let i = 1; i <= peak; i += 1) expect(chroma[i]!).toBeGreaterThan(chroma[i - 1]!);
    for (let i = peak + 1; i < chroma.length; i += 1)
      expect(chroma[i]!).toBeLessThan(chroma[i - 1]!);
  });

  it("documents which steps are safe as text on the page background", () => {
    const bg = color("background");
    // 700 and darker carry body text; 600 is large-text and non-text only.
    expect(contrastRatio(parsed[7]!.rgb, bg)).toBeGreaterThanOrEqual(AA.normalText);
    expect(contrastRatio(parsed[6]!.rgb, bg)).toBeGreaterThanOrEqual(AA.nonText);
    expect(contrastRatio(parsed[6]!.rgb, bg)).toBeLessThan(AA.normalText);
  });
});

describe("theme wiring", () => {
  it("maps every --color-* in @theme inline onto a token that exists", () => {
    const inlineBlock = /@theme inline\s*\{([\s\S]*?)\n\}/.exec(stripComments(THEME));
    expect(inlineBlock?.[1]).toBeDefined();

    const reference = /--color-[\w-]+\s*:\s*var\(--([\w-]+)\)/g;
    const missing: string[] = [];
    let match: RegExpExecArray | null;
    while ((match = reference.exec(inlineBlock![1]!)) !== null) {
      const referenced = match[1]!;
      if (!tokens.has(referenced)) missing.push(referenced);
    }
    expect(
      missing,
      `@theme inline references undeclared tokens: ${missing.join(", ")}`,
    ).toEqual([]);
  });

  it("keeps the type scale capped at 60px", () => {
    for (const step of ["7xl", "8xl", "9xl"]) {
      expect(THEME).toMatch(new RegExp(`--text-${step}:\\s*initial`));
    }
  });

  it("allows only the two tinted elevations", () => {
    for (const step of ["2xs", "xs", "sm", "md", "lg", "xl", "2xl"]) {
      expect(THEME).toMatch(new RegExp(`--shadow-${step}:\\s*initial`));
    }
    expect(THEME).toContain("--shadow-raised:");
    expect(THEME).toContain("--shadow-overlay:");
  });

  it("honours reduced motion from both the OS and the in-app setting", () => {
    expect(THEME).toContain("prefers-reduced-motion: reduce");
    expect(THEME).toContain('[data-reduce-motion="true"]');
  });
});

/**
 * The brand generator has to know what its output will sit on, and it takes a
 * copy rather than parsing CSS at runtime. This is the guard on that copy: the
 * generator's promises are only worth anything if it is measuring against the
 * surfaces the app actually renders.
 */
describe("the surfaces the brand generator derives against", () => {
  it.each(Object.entries(LIGHT_SURFACES))("--%s matches theme.css", (name, value) => {
    expect(color(name)).toBe(value);
  });

  it("knows which brand colour theme.css already ships", () => {
    // When a tenant is on this colour the generator stands down, so the two
    // have to agree on what "already the default" means.
    expect(color("primary")).toBe(DEFAULT_BRAND);
  });

  it("covers every surface a brand token is checked against", () => {
    expect(Object.keys(LIGHT_SURFACES).toSorted()).toEqual([
      "background",
      "card",
      "muted",
    ]);
  });
});
