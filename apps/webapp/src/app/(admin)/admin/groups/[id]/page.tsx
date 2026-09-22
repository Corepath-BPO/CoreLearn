import type { Metadata } from "next";

import { GroupDetailView } from "@/features/admin/people/group-detail";

export const metadata: Metadata = {
  title: "Group",
  description: "Who is in it, and what that puts them on.",
};

export default async function AdminGroupPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <GroupDetailView groupId={id} />;
}
