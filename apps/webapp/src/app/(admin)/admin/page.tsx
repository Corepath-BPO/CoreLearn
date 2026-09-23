import type { Metadata } from "next";

import { AdminDashboard } from "@/features/admin/admin-dashboard";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "What needs you, and how it is going.",
};

export default function AdminDashboardPage() {
  return <AdminDashboard />;
}
