import type { Metadata } from "next";

import { ConsoleStaffMember } from "@/features/console/console-staff-member";

export const metadata: Metadata = { title: "Member of staff" };

export default async function ConsoleStaffMemberPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ConsoleStaffMember id={id} />;
}
