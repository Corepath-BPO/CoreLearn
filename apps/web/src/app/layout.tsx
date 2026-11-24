import type { Metadata } from "next";
import type { ReactNode } from "react";

import { MotionProviders } from "@/components/motion/motion-providers";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { fontDisplay, fontSans } from "@/lib/fonts";
import { SITE_URL } from "@/lib/site";

import "./globals.css";

const DESCRIPTION =
  "CoreLearn is a learning platform for workplace training: build a course, enrol your team, and see who finished.";

export const metadata: Metadata = {
  // Makes every page's relative `openGraph.url` and canonical resolve.
  metadataBase: new URL(SITE_URL),
  title: {
    default: "CoreLearn — training people actually finish",
    template: "%s · CoreLearn",
  },
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "CoreLearn",
    title: "CoreLearn — training people actually finish",
    description: DESCRIPTION,
    locale: "en_GB",
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" className={`${fontSans.variable} ${fontDisplay.variable}`}>
      <body className="flex min-h-dvh flex-col bg-background text-foreground">
        {/* First tab stop on every page: a header full of nav is a long way to
            tab past when the content is what you came for. */}
        <a
          href="#main"
          className="sr-only rounded-control bg-primary px-4 py-2 font-medium text-primary-foreground focus:not-sr-only focus:absolute focus:top-3 focus:left-3 focus:z-50"
        >
          Skip to content
        </a>

        <MotionProviders>
          <SiteHeader />
          <main id="main" className="flex-1">
            {children}
          </main>
          <SiteFooter />
        </MotionProviders>
      </body>
    </html>
  );
}
