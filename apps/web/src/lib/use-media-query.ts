"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether a media query matches. False on the server and at first paint, then
 * the real value.
 *
 * For choosing behaviour only — pinning a section, say. Layout belongs in CSS,
 * which knows the answer before any JavaScript runs.
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", onChange);
      return () => {
        media.removeEventListener("change", onChange);
      };
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
