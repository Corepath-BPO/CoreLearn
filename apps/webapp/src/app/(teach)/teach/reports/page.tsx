import type { Metadata } from "next";

import { AdminReports } from "@/features/admin/admin-reports";

export const metadata: Metadata = {
  title: "Progress",
  description: "How the people on your courses are getting on.",
};

export default function TeachReportsPage() {
  return <AdminReports />;
}
