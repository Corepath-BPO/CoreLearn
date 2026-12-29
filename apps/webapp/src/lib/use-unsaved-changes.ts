"use client";

import { useEffect } from "react";

/**
 * Warns before the tab closes on unsaved work.
 *
 * Only covers leaving the page entirely — closing the tab, a refresh, a typed
 * URL. Next's client-side router does not fire `beforeunload`, and App Router
 * has no supported way to block a navigation, so an in-app link away from a
 * dirty form still loses it, unless the screen asks with `useLeavingByLink`
 * below. Screens that can be dirty therefore also say so on the page rather
 * than relying on this.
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

/**
 * Stops a link that leaves the page while there is unsaved work, and hands its
 * address over so the screen can ask first.
 *
 * Listens on the document, so it covers the shell's menu and top bar as well
 * as the screen's own links; `next/link` leaves a click alone once it has been
 * prevented. Not covered: `router.push` from the command menu, and the
 * browser's Back button. Links that open elsewhere, and a click meant to open
 * a new tab, lose nothing and are let through.
 */
export function useLeavingByLink(
  dirty: boolean,
  onLeaving: (address: string) => void,
): void {
  useEffect(() => {
    if (!dirty) return;

    function onClick(event: MouseEvent) {
      if (event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target instanceof Element ? event.target.closest("a") : null;
      if (!link?.href || link.hasAttribute("download")) return;
      if (link.target !== "" && link.target !== "_self") return;
      // Another site is a full page load, which `beforeunload` asks about.
      if (link.origin !== window.location.origin) return;
      if (link.pathname === window.location.pathname) return;

      event.preventDefault();
      onLeaving(`${link.pathname}${link.search}${link.hash}`);
    }

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, onLeaving]);
}
