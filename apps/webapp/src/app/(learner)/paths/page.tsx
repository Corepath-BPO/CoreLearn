import type { Metadata } from "next";

import { PathsList } from "@/features/paths/paths-list";

export const metadata: Metadata = {
  title: "Paths",
  description: "Courses grouped into a route worth following.",
};

export default function PathsPage() {
  return <PathsList />;
}
