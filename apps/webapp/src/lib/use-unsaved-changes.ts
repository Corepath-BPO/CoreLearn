"use client";

import { useEffect } from "react";

/**
 * Warns before the tab closes on unsaved work.
 *
 * Only covers leaving the page entirely — closing the tab, a refresh, a typed
 * URL. Next's client-side router does not fire `beforeunload`, and App Router
 * has no supported way to block a navigation, so an in-app link away from a
 * dirty form still loses it. Screens that can be dirty therefore also say so
 * on the page rather than relying on this.
 *
 * The listener is only attached while there is something to lose: a page that
 * always has one is a page the browser may treat as ineligible for the
 * back-forward cache.
 */
export function useUnsavedChangesWarning(dirty: boolean): void {
  useEffect(() => {
    if (!dirty) return;

    function onBeforeUnload(event: BeforeUnloadEvent) {
      // Browsers ignore custom text and show their own wording; calling
      // preventDefault is what actually triggers the prompt.
      event.preventDefault();
    }

    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [dirty]);
}
