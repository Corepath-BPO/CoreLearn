import type { Metadata } from "next";
import type { ReactNode } from "react";

import { ConsoleProviders } from "@/features/console/console-shell";

/*
 * The console: CoreLearn's own staff, at console.<domain> and nowhere else.
 * The proxy serves these pages there without the /console prefix, and refuses
 * them at every other address (lib/console.ts, DECISIONS 228).
 */
export const metadata: Metadata = {
  title: { default: "Console", template: "%s · CoreLearn Console" },
  robots: { index: false, follow: false },
};

export default function ConsoleLayout({ children }: { children: ReactNode }) {
  return <ConsoleProviders>{children}</ConsoleProviders>;
}
