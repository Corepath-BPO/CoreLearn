import type { Check } from "@phosphor-icons/react/dist/ssr";

/**
 * The type of a Phosphor icon component.
 *
 * Derived from a real icon rather than deep-imported from the package's
 * internal type module, so it survives Phosphor moving its type definitions.
 */
export type PhosphorIcon = typeof Check;

export type IconWeight = "thin" | "light" | "regular" | "bold" | "fill" | "duotone";

/**
 * The one weight CoreLearn uses for UI chrome.
 *
 * Kept here rather than repeated in every component so the choice is a
 * single-line change. Pending approval at the M1 review — the kitchen sink
 * shows all four candidates side by side.
 */
export const ICON_WEIGHT: IconWeight = "bold";

/** Fill is reserved for "this is done / you earned this" states. */
export const ICON_WEIGHT_ACTIVE: IconWeight = "fill";
