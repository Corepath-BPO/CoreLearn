import type { ThemePreference } from "@corelearn/contracts";

/**
 * Turning a preference into the attribute the stylesheet reads.
 *
 * Shared between the component that applies it and the tests, so there is one
 * answer to "what does system mean right now" rather than two that drift.
 */

/** Shared with the pre-paint script in layout.tsx. Change both together. */
export const THEME_CACHE_KEY = "corelearn.theme.v1";

export function resolveTheme(preference: ThemePreference): "light" | "dark" {
  if (preference !== "system") return preference;
  // Absent in a server render and in a test environment without matchMedia;
  // light is the palette theme.css ships, so it is the honest fallback.
  if (typeof window === "undefined" || !window.matchMedia) return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}
