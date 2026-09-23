import type { Metadata } from "next";

import { AdminReports } from "@/features/admin/admin-reports";

export const metadata: Metadata = {
  title: "Reports",
  description: "Completion and progress, for a period you choose.",
};

export default function AdminReportsPage() {
  return <AdminReports />;
}
