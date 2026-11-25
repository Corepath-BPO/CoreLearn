import type { Metadata } from "next";

import { ConsoleOverview } from "@/features/console/console-overview";

export const metadata: Metadata = { title: "Overview" };

export default function ConsoleOverviewPage() {
  return <ConsoleOverview />;
}
