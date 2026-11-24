import type { Metadata } from "next";

import { PathBuilder } from "@/features/admin/delivery/path-builder";

export const metadata: Metadata = {
  title: "Path builder",
  description: "Which courses, in what order.",
};

export default async function TeachPathPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PathBuilder pathId={id} />;
}
