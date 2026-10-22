import type { Metadata } from "next";
import { headers } from "next/headers";
import type { ReactNode } from "react";

import { DevToolbar } from "@/components/dev-toolbar";
import { Providers } from "@/components/providers";
import { certificateFontVariables, fontDisplay, fontSans } from "@/lib/fonts";

import "./globals.css";

/**
 * The vendor's name, on purpose, and the only place in the app left showing
 * it by default.
 *
 * DocumentTitle rewrites this in the browser as soon as the tenant is known,
 * so nobody using the product sees it. What is left is what the *server*
 * says to somebody it cannot identify — a link preview, a crawler — and for
 * them "CoreLearn" is the truthful answer, because the server genuinely does
 * not know whose product the link points at. Phase 2 resolves the tenant from
 * the host and this becomes their name for everyone.
 *
 * Every page description is written without a product name in it, which is
 * both the house style and what keeps the rest of this honest; a test walks
 * the app directory to keep it that way.
 */
export const metadata: Metadata = {
  title: { default: "CoreLearn", template: "%s · CoreLearn" },
  description: "Workplace learning that people actually finish.",
};

/**
 * Paints the theme and the organisation's colour before the first frame.
 *
 * Both arrive over the wire — the tenant's colour with the tenant, the theme
 * with the session — so without this every load would start light and green
 * and turn a moment later, on every page, forever. BrandTheme and
 * ThemePreference write what they resolve to localStorage; this reads it back
 * before the browser has parsed the body.
 *
 * The theme goes on first, because the brand tokens are derived against the
 * surfaces of whichever palette is showing, and a dark palette painted after
 * light-derived tokens is a frame of the wrong contrast.
 *
 * Inline in <head>, not `next/script`. A `beforeInteractive` script is not
 * inlined at all — Next pushes it onto a `self.__next_s` queue that its own
 * runtime drains, which is long after first paint. The e2e test loads a page
 * with the mock set to its slowest latency and reads the token straight after
 * DOMContentLoaded, which is the difference between the two.
 *
 * It is deliberately tiny and deliberately silent: a brand colour is not worth
 * a blank page, so any failure leaves the default palette in place. Keys are
 * checked for the custom-property prefix because what comes out of storage is
 * only ever as trustworthy as what could be typed into a console.
 *
 * Phase 2 puts these in a server-rendered <style> from the request's tenant,
 * and this goes away with it.
 */
const PAINT_BRAND = `try{var r=document.documentElement;var p=localStorage.getItem("corelearn.theme.v1")||"system";r.dataset.theme=p==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):p;var s=localStorage.getItem("corelearn.brand.v1");if(s){var t=JSON.parse(s);for(var k in t)if(k.slice(0,2)==="--")r.style.setProperty(k,t[k])}}catch(e){}`;

export default async function RootLayout({ children }: { children: ReactNode }) {
  /*
   * The CSP nonce the proxy minted for this request. Reading a request header
   * is also what makes every page render per request, which a nonce requires:
   * see proxy.ts. Absent only if the proxy did not run, in which case there is
   * no policy for the script to satisfy either.
   */
  const nonce = (await headers()).get("x-nonce") ?? undefined;

  return (
    <html
      lang="en"
      className={`${fontSans.variable} ${fontDisplay.variable} ${certificateFontVariables}`}
      // The script writes custom properties onto this element before React
      // hydrates, so the client always carries a style attribute the server
      // HTML does not. That difference is the point, not a mismatch.
      suppressHydrationWarning
    >
      <head>
        {/*
          Ours rather than Next's. Next emits this link without a
          `crossorigin` attribute outside a Vercel preview, and a manifest
          fetched anonymously carries no cookie — which is the only way the
          route knows whose product it is naming in phase 1.
        */}
        <link rel="manifest" href="/manifest.webmanifest" crossOrigin="use-credentials" />
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: PAINT_BRAND }} />
      </head>
      <body className="min-h-dvh bg-background text-foreground">
        <Providers>
          {children}
          <DevToolbar />
        </Providers>
      </body>
    </html>
  );
}
