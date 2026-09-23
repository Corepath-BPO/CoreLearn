import type { Metadata } from "next";

import { PathDetailView } from "@/features/paths/path-detail";

export const metadata: Metadata = {
  title: "Path",
  description: "Where you are on this path, and what comes next.",
};

export default async function PathPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <PathDetailView slug={slug} />;
}
