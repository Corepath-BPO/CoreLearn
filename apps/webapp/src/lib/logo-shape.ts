"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether a logo can stand in for the organisation's name.
 *
 * In a 32px header strip only a wide logo can: a wordmark at that height is
 * still legible, but a square one is a symbol, and any words drawn inside it
 * are too small to read. So a wide logo stands alone and anything squarer has
 * the platform name set beside it. Nobody has to say which kind they uploaded,
 * because the picture says it.
 *
 * The shape is only known once the picture has loaded, so it is remembered per
 * address — for the session, and in storage across reloads — and the header
 * settles on the right layout from the first paint after the first visit.
 * See docs/DECISIONS.md 197.
 */
export type LogoShape = "wide" | "compact";

/** Twice as wide as tall: the narrowest wordmark that still reads at 32px. */
export const WIDE_LOGO_RATIO = 2;

export function shapeOf(width: number, height: number): LogoShape | null {
  if (!(width > 0) || !(height > 0)) return null;
  return width / height >= WIDE_LOGO_RATIO ? "wide" : "compact";
}

/**
 * The shape of a loaded `<img>`. Its natural size first, which no stylesheet
 * can bend; failing that — Firefox gives an SVG with only a viewBox no natural
 * size — the box it was laid out in, which is only honest where the caller
 * has not capped the width below the logo's own proportions.
 */
export function measureLogo(img: HTMLImageElement): LogoShape | null {
  return (
    shapeOf(img.naturalWidth, img.naturalHeight) ??
    shapeOf(img.clientWidth, img.clientHeight)
  );
}

const memory = new Map<string, LogoShape>();
const listeners = new Set<() => void>();

/**
 * A short key for the address. It may be a data: URI carrying the whole
 * picture, which is no thing to use as a storage key.
 */
function storageKey(url: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < url.length; i++) {
    hash ^= url.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `corelearn.logo-shape.v1.${(hash >>> 0).toString(36)}`;
}

function read(url: string): LogoShape | null {
  const known = memory.get(url);
  if (known) return known;
  try {
    const stored = window.localStorage.getItem(storageKey(url));
    if (stored === "wide" || stored === "compact") {
      memory.set(url, stored);
      return stored;
    }
  } catch {
    // No storage: it is measured again on every visit, which is all this saves.
  }
  return null;
}

export function rememberLogoShape(url: string, shape: LogoShape | null) {
  if (shape === null || memory.get(url) === shape) return;
  memory.set(url, shape);
  try {
    window.localStorage.setItem(storageKey(url), shape);
  } catch {
    // Remembered for this session only.
  }
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * The shape of the logo at this address, or null until it has been seen.
 * Read through useSyncExternalStore for the reason useStoredFlag is: the
 * server has no storage, and the client corrects it during hydration.
 */
export function useLogoShape(url: string | null): LogoShape | null {
  return useSyncExternalStore(
    subscribe,
    () => (url === null ? null : read(url)),
    () => null,
  );
}
