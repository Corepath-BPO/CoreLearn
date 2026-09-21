import type { Metadata } from "next";
import type { ReactNode } from "react";

import { fontDisplay, fontSans } from "@/lib/fonts";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CoreLearn", template: "%s · CoreLearn" },
  description:
    "CoreLearn is a learning platform for workplace training: build a course, enrol your team, and see who finished.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${fontSans.variable} ${fontDisplay.variable}`}>
      <body className="min-h-dvh bg-background text-foreground">{children}</body>
    </html>
  );
}
