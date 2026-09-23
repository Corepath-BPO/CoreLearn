import type { Metadata } from "next";

import { AdminGroups } from "@/features/admin/people/admin-groups";

export const metadata: Metadata = {
  title: "Groups",
  description: "How people are organised, and what that puts them on.",
};

export default function AdminGroupsPage() {
  return <AdminGroups />;
}
