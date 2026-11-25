import type { Metadata } from "next";

import { ConsoleSecurity } from "@/features/console/console-security";

export const metadata: Metadata = { title: "Your security" };

export default function ConsoleSecurityPage() {
  return <ConsoleSecurity />;
}
