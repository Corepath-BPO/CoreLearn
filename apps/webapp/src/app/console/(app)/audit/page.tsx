import type { Metadata } from "next";

import { ConsoleAudit } from "@/features/console/console-audit";

export const metadata: Metadata = { title: "Audit log" };

export default function ConsoleAuditPage() {
  return <ConsoleAudit />;
}
