import { cookies } from "next/headers";

import { BRAND_COOKIE, readBrandCookie, VENDOR_MANIFEST } from "@/lib/brand-cookie";

/**
 * The web app manifest, so the learner side can be installed to a phone home
 * screen.
 *
 * Installed to a home screen this is the name and the colour somebody lives
 * with, which makes it the one piece of white-labelling that has to happen on
 * the server: a manifest is fetched by the browser itself, outside the page,
 * so no client component can reach it. In phase 1 the tenant lives in the
 * browser, so the browser is what tells us — BrandTheme writes a cookie and
 * this reads it back. That is the shape phase 2 uses for real, where the
 * tenant comes off the request; only the lookup changes.
 *
 * A route handler rather than Next's `manifest.ts` convention, and the reason
 * is the `<link>` rather than the response. Next emits that link without a
 * `crossorigin` attribute unless it is building a Vercel preview, and without
 * one the browser fetches a manifest anonymously — the cookie never arrives
 * and every organisation gets ours. Owning the link in the layout is what
 * lets it say `use-credentials`.
 *
 * `background_color` is the brand near-white rather than pure white: it is the
 * splash colour and should match the app background it hands off to. That one
 * does not move, because the surfaces never do.
 */
export async function GET(): Promise<Response> {
  const brand = readBrandCookie((await cookies()).get(BRAND_COOKIE)?.value);

  const manifest = {
    name: brand?.name ?? VENDOR_MANIFEST.name,
    short_name: brand?.shortName ?? VENDOR_MANIFEST.shortName,
    description: VENDOR_MANIFEST.description,
    start_url: "/",
    display: "standalone",
    background_color: "#FCFDFA",
    theme_color: brand?.themeColor ?? VENDOR_MANIFEST.themeColor,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };

  return new Response(JSON.stringify(manifest), {
    headers: {
      "Content-Type": "application/manifest+json",
      // It varies by who is asking, so it belongs to them and to nobody else.
      "Cache-Control": "private, no-store",
      Vary: "Cookie",
    },
  });
}
