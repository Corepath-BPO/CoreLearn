import type { Metadata } from "next";

import { ConsoleSignups } from "@/features/console/console-signups";

export const metadata: Metadata = { title: "Sign-up requests" };

export default function ConsoleSignupsPage() {
  return <ConsoleSignups />;
}
