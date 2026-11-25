import type { Metadata } from "next";

import { ConsolePricingPage } from "@/features/console/console-pricing";

export const metadata: Metadata = { title: "Pricing" };

export default function ConsolePricing() {
  return <ConsolePricingPage />;
}
