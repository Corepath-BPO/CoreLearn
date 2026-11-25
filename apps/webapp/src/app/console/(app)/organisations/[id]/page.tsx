import type { Metadata } from "next";

import { ConsoleOrganisationDetail } from "@/features/console/console-organisation";

export const metadata: Metadata = { title: "Organisation" };

export default async function ConsoleOrganisationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ConsoleOrganisationDetail id={id} />;
}
