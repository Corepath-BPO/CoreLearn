import type { Metadata } from "next";

import { ConsoleRoles } from "@/features/console/console-roles";

export const metadata: Metadata = { title: "Roles" };

export default function ConsoleRolesPage() {
  return <ConsoleRoles />;
}
