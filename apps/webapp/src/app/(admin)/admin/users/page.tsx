import type { Metadata } from "next";

import { AdminUsers } from "@/features/admin/people/admin-users";

export const metadata: Metadata = {
  title: "Users",
  description: "Everyone with an account, and what they can reach.",
};

export default function AdminUsersPage() {
  return <AdminUsers />;
}
