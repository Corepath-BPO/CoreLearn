import type { Metadata } from "next";

import { ConsoleStaff } from "@/features/console/console-staff";

export const metadata: Metadata = { title: "Staff" };

export default function ConsoleStaffPage() {
  return <ConsoleStaff />;
}
