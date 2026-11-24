import { cn } from "@corelearn/ui/lib/utils";

/*
 * The only hex literals allowed in a component, and the rule is disabled here
 * deliberately: these are fixed brand identity rather than theme values. A
 * logo that changed colour with the theme would stop being the logo — it has
 * to look the same on a dark surface, in an email, and on a printed
 * certificate, none of which read CoreLearn's CSS variables.
 */
/* eslint-disable no-restricted-syntax -- fixed brand identity; see above. */
/** Leaf green: the dots along the path. */
const LEAF = "#7BC043";
/** Reward gold: the last dot, the one the path climbs towards. */
const GOLD = "#F2B33D";
/* eslint-enable no-restricted-syntax */

type Dot = { cx: number; cy: number; r: number; fill: string };

/** Six dots growing along a C. The full mark, legible at 40px and up. */
const MARK: readonly Dot[] = [
  { cx: 73.17, cy: 76.71, r: 4.0, fill: LEAF },
  { cx: 45.95, cy: 83.5, r: 5.5, fill: LEAF },
  { cx: 23.84, cy: 66.23, r: 7.0, fill: LEAF },
  { cx: 23.84, cy: 38.17, r: 8.5, fill: LEAF },
  { cx: 45.95, cy: 20.9, r: 10.0, fill: LEAF },
  { cx: 73.17, cy: 27.69, r: 11.5, fill: GOLD },
];

/**
 * The full mark's dots, for drawings of the mark that are not this SVG — the
 * marketing site builds its 3D hero from them. Sharing the numbers is what
 * keeps that drawing the logo rather than something near it.
 */
export const BRAND_MARK_DOTS = MARK;

/** Below 40px six dots muddy together, so the brand kit drops to four larger ones. */
const MARK_SMALL: readonly Dot[] = [
  { cx: 69.0, cy: 81.46, r: 8.0, fill: LEAF },
  { cx: 28.49, cy: 74.32, r: 10.5, fill: LEAF },
  { cx: 28.49, cy: 33.18, r: 13.0, fill: LEAF },
  { cx: 69.0, cy: 26.04, r: 15.5, fill: GOLD },
];

export type BrandMarkProps = {
  size?: number;
  /**
   * Names the mark for assistive tech. Leave unset when adjacent text already
   * says "CoreLearn", so screen readers do not hear the brand twice.
   */
  label?: string;
  className?: string;
};

/**
 * The CoreLearn mark: the "Learning Path" dots from the brand kit, inlined.
 *
 * Inline rather than an `<img>` because the mark is four to six circles and a
 * request for it would cost more than the markup does. The brand colors are
 * literal hex, not theme tokens, on purpose: they are fixed brand identity and
 * stay put wherever the mark lands.
 *
 * Picking the four-dot cut below 40px is the brand kit's rule, not a detail
 * callers should have to remember — see `brand/README.md`.
 */
export function BrandMark({ size = 32, label, className }: BrandMarkProps) {
  const dots = size < 40 ? MARK_SMALL : MARK;

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={cn("shrink-0", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {label ? <title>{label}</title> : null}
      {dots.map((dot) => (
        <circle
          key={`${String(dot.cx)}-${String(dot.cy)}`}
          cx={dot.cx}
          cy={dot.cy}
          r={dot.r}
          fill={dot.fill}
        />
      ))}
    </svg>
  );
}
