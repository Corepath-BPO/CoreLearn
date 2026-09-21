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

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${fontSans.variable} ${fontDisplay.variable}`}>
      <body className="min-h-dvh bg-background text-foreground">
        <Providers>
          {children}
          <DevToolbar />
        </Providers>
      </body>
    </html>
  );
}
