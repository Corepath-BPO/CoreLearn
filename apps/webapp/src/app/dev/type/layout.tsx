import type { ReactNode } from "react";

import { fontAltDisplay, fontAltSans } from "@/lib/fonts";

/**
 * The alternative pairing is only needed for the comparison on this page, so
 * it is loaded here rather than in the root layout — no other route pays for
 * two extra font families.
 */
export default function TypeSpecimenLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${fontAltSans.variable} ${fontAltDisplay.variable}`}>{children}</div>
  );
}
