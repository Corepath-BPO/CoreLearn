"use client";

import { useEffect } from "react";
import { useSession } from "@corelearn/api-client";

import { THEME_CACHE_KEY, resolveTheme } from "@/lib/theme";

/**
 * Mirrors the saved theme onto `<html data-theme>`.
 *
 * The same shape as MotionPreference, and for the same reason: the preference
 * belongs to the person rather than to the browser, so it lives on their
 * record and follows them to another machine. What the stylesheet reads is an
 * attribute, and this is the wire between the two.
 *
 * "system" is resolved here rather than in CSS. A `prefers-color-scheme` media
 * query would be simpler and could not be overridden — somebody whose laptop
 * is dark but who wants CoreLearn light has to be able to say so, and a query
 * has no way to hear it.
 *
 * The resolved value is cached so the script in the layout can paint it
 * before the first frame; without that, every load starts light and turns.
 */
export function ThemePreference() {
  const preference = useSession().data?.user.preferences.theme ?? null;

  useEffect(() => {
    if (preference === null) return;

    const root = document.documentElement;

    // Narrowed once, so the listener below closes over a value rather than a
    // nullable the compiler has to be talked out of on every call.
    const chosen = preference;

    function apply() {
      // Read at apply time, not at effect time: a system preference can change
      // while the page is open, and somebody who turns their laptop dark at
      // dusk should not have to reload.
      root.dataset.theme = resolveTheme(chosen);
    }

    apply();

    try {
      window.localStorage.setItem(THEME_CACHE_KEY, chosen);
    } catch {
      // Storage blocked. The theme is applied for this page view, which is
      // the part that matters; the next load pays for a flash.
    }

    if (chosen !== "system") return;

    const query = window.matchMedia("(prefers-color-scheme: dark)");
    query.addEventListener("change", apply);
    return () => {
      query.removeEventListener("change", apply);
    };
  }, [preference]);

  return null;
}
