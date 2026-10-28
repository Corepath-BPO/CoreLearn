import type { Metadata } from "next";

import { AdminDashboard } from "@/features/admin/admin-dashboard";

export const metadata: Metadata = {
  title: "Teaching",
  description: "Your courses, your learners, and what needs marking.",
};

export default function TeachDashboardPage() {
  return <AdminDashboard />;
}
