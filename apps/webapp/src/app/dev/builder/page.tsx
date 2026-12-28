import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BuilderPrototype } from "@/features/dev/builder-prototype/builder-prototype";

export const metadata: Metadata = {
  title: "Course builder prototype",
  description: "The redesigned course builder, clickable, held in the browser only.",
};

/**
 * The course builder redesign, to try before it is built (COR-8, step 1).
 * Development builds only: nothing here is saved, and it is not a page anybody
 * using the product should find.
 */
export default function BuilderPrototypePage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <BuilderPrototype />;
}
