"use client";

import { useSyncExternalStore } from "react";

/**
 * True when motion should be suppressed, from either source:
 * the OS setting, or the in-app "Reduce motion" preference, which sets
 * `data-reduce-motion="true"` on the document element.
 *
 * The CSS in theme.css already collapses transitions for both. This hook is
 * for the cases CSS cannot reach — skipping confetti, swapping an orchestrated
 * sequence for a crossfade, choosing not to animate a number counting up.
 */

const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  const media = window.matchMedia(QUERY);
  media.addEventListener("change", onChange);

  // The in-app setting is an attribute, so it needs an observer of its own.
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-reduce-motion"],
  });

  return () => {
    media.removeEventListener("change", onChange);
    observer.disconnect();
  };
}

function getSnapshot(): boolean {
  if (typeof window === "undefined") return true;
  return (
    window.matchMedia(QUERY).matches ||
    document.documentElement.dataset.reduceMotion === "true"
  );
}

/** Server render assumes reduced motion, so nothing animates before hydration. */
function getServerSnapshot(): boolean {
  return true;
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
