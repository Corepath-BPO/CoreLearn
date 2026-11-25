import type { Metadata } from "next";

import { ConsoleOrganisations } from "@/features/console/console-organisations";

export const metadata: Metadata = { title: "Organisations" };

export default function ConsoleOrganisationsPage() {
  return <ConsoleOrganisations />;
}
