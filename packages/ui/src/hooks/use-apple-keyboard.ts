"use client";

import { useSyncExternalStore } from "react";

type NavigatorLike = {
  readonly platform?: string;
  /** Chromium's newer source for the same thing; not in every browser. */
  readonly userAgentData?: { readonly platform?: string };
};

/** True on a Mac, iPhone or iPad — where the shortcut key is ⌘, not Ctrl. */
export function isApplePlatform(nav: NavigatorLike | undefined): boolean {
  const platform = nav?.userAgentData?.platform ?? nav?.platform ?? "";
  return /mac|iphone|ipad|ipod/i.test(platform);
}

function subscribe(): () => void {
  // The platform does not change while the page is open.
  return () => undefined;
}

/**
 * Whether the person's keyboard is an Apple one.
 *
 * The server cannot know, so it draws "Ctrl" — most people are not on a Mac —
 * and a Mac corrects it to ⌘ as the page hydrates. `useSyncExternalStore`
 * rather than an effect, so that correction is not a hydration mismatch.
 */
export function useAppleKeyboard(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => isApplePlatform(navigator as NavigatorLike),
    () => false,
  );
}
