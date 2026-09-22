import type { Metadata } from "next";
import type { ReactNode } from "react";

import { DevToolbar } from "@/components/dev-toolbar";
import { Providers } from "@/components/providers";
import { fontDisplay, fontSans } from "@/lib/fonts";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CoreLearn", template: "%s · CoreLearn" },
  description: "Workplace learning that people actually finish.",
};

/**
 * Paints the organisation's colour before the first frame.
 *
 * The tenant arrives over the wire, so without this every load would start
 * green and turn to the organisation's colour a moment later, on every page,
 * forever. BrandTheme writes the derived tokens to localStorage as soon as it
 * has them; this reads them back before the browser has parsed the body.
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
const PAINT_BRAND = `try{var s=localStorage.getItem("corelearn.brand.v1");if(s){var t=JSON.parse(s),r=document.documentElement;for(var k in t)if(k.slice(0,2)==="--")r.style.setProperty(k,t[k])}}catch(e){}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      className={`${fontSans.variable} ${fontDisplay.variable}`}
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
        <script dangerouslySetInnerHTML={{ __html: PAINT_BRAND }} />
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
