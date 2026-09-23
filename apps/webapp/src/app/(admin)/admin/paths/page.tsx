import type { Metadata } from "next";

import { AdminPaths } from "@/features/admin/delivery/admin-paths";

export const metadata: Metadata = {
  title: "Learning paths",
  description: "Courses in a deliberate order.",
};

export default function AdminPathsPage() {
  return <AdminPaths />;
}
