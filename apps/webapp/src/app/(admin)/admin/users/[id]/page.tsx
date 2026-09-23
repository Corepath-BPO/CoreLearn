import type { Metadata } from "next";

import { UserDetailView } from "@/features/admin/people/user-detail";

export const metadata: Metadata = {
  title: "Person",
  description: "What this person is on, and how far through.",
};

export default async function AdminUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <UserDetailView userId={id} />;
}
