"use client";

import { useSyncExternalStore } from "react";

/**
 * Which palette is on the page right now.
 *
 * Reads the `data-theme` attribute the app sets on `<html>` rather than any
 * theme library, because that attribute is what the stylesheet actually
 * obeys. A component asking a second source of truth is a component that can
 * disagree with the page it is drawn on — which is exactly what the toaster
 * did while it was asking next-themes and nothing was providing one.
 *
 * `useSyncExternalStore` rather than an effect: the attribute is external
 * state that changes without React's involvement, and this is the hook for
 * exactly that. The server snapshot is light, which is the palette `:root`
 * declares.
 */

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme"],
  });
  return () => {
    observer.disconnect();
  };
}

export function useDataTheme(): "light" | "dark" {
  return useSyncExternalStore(
    subscribe,
    () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"),
    () => "light" as const,
  );
}
