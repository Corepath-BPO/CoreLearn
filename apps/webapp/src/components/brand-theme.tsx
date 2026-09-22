"use client";

import { useEffect } from "react";
import { useSession, useTenant } from "@corelearn/api-client";
import {
  brandTokenEntries,
  DARK_SURFACES,
  DEFAULT_BRAND,
  deriveBrandTokens,
  LIGHT_SURFACES,
} from "@corelearn/ui/lib/brand";

import { BRAND_COOKIE, brandCookieValue } from "@/lib/brand-cookie";
import { resolveTheme } from "@/lib/theme";
import { useProductName } from "@/lib/use-product-name";

/**
 * Repaints the interface in the organisation's colour.
 *
 * The brand tokens are set as inline custom properties on `<html>`, which
 * beats the `:root` block in theme.css without touching it — so the default
 * green stays the fallback for anyone whose tenant has not loaded, and for
 * the marketing site, which has no tenant at all.
 *
 * Only the primary family moves. Surfaces, text and the status colours are
 * fixed, because they are what the derivation measures against: letting an
 * organisation set those too would mean re-deriving everything against
 * everything, and there is no brief asking for a white-label product.
 *
 * Which surfaces, though, depends on the theme — so this re-derives when the
 * palette changes. The same green is darkened to be legible as text on a
 * light page and left alone on a dark one, and tokens derived against the
 * wrong page are the quiet kind of contrast failure.
 *
 * It also writes the cookie the manifest route reads. A manifest is fetched
 * by the browser outside the page, so the server has to answer it on its own
 * — and in phase 1 the browser is the only thing that knows whose product
 * this is. Phase 2 renders all of this server-side from the request's tenant,
 * and the component goes away along with the script in the layout.
 */

/** Shared with the pre-paint script in layout.tsx. Change both together. */
export const BRAND_CACHE_KEY = "corelearn.brand.v1";

export function BrandTheme() {
  const brandColor = useTenant().data?.brandColor;
  const productName = useProductName();
  // The palette in force, because the derivation measures against the
  // surfaces it will actually land on: the same green needs darkening to be
  // legible on a light page and nothing at all on a dark one.
  const theme = useSession().data?.user.preferences.theme ?? null;

  useEffect(() => {
    if (!brandColor) return;

    // Session-scoped and same-site: it exists to answer one request from this
    // browser, not to follow anybody around.
    document.cookie = [
      `${BRAND_COOKIE}=${brandCookieValue({
        name: productName,
        themeColor: brandColor,
      })}`,
      "path=/",
      "SameSite=Lax",
      "Max-Age=86400",
    ].join("; ");
  }, [brandColor, productName]);

  useEffect(() => {
    if (!brandColor) return;

    const root = document.documentElement;

    // On the default colour, stand down: theme.css already has a palette a
    // designer built, and a generated approximation of it would be worse.
    // Properties set on a previous colour are cleared rather than left behind.
    const surfaces =
      theme !== null && resolveTheme(theme) === "dark" ? DARK_SURFACES : LIGHT_SURFACES;

    if (brandColor.toLowerCase() === DEFAULT_BRAND) {
      for (const [name] of brandTokenEntries(
        deriveBrandTokens(DEFAULT_BRAND, surfaces),
      )) {
        root.style.removeProperty(name);
      }
      try {
        window.localStorage.removeItem(BRAND_CACHE_KEY);
      } catch {
        // Storage blocked; nothing was cached to remove.
      }
      return;
    }

    const entries = brandTokenEntries(deriveBrandTokens(brandColor, surfaces));
    for (const [name, value] of entries) root.style.setProperty(name, value);

    try {
      // Cached so the next page load starts in the right colour rather than
      // flashing green while the tenant request is in flight.
      window.localStorage.setItem(
        BRAND_CACHE_KEY,
        JSON.stringify(Object.fromEntries(entries)),
      );
    } catch {
      // Storage blocked. The colour is already applied for this page view,
      // which is the part that matters; the next load pays for a flash.
    }
  }, [brandColor, theme]);

  return null;
}
