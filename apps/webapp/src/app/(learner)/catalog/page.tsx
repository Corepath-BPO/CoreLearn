import type { Metadata } from "next";

import { Catalog } from "@/features/catalog/catalog";

export const metadata: Metadata = {
  title: "Catalog",
  description: "Courses you can take whenever you want.",
};

export default function CatalogPage() {
  return <Catalog />;
}
