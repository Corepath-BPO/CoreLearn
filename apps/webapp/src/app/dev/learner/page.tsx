import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { LearnerPrototype } from "@/features/dev/learner-prototype/learner-prototype";

export const metadata: Metadata = {
  title: "Learner L1 prototype",
  description: "The To do home and player changes, clickable, held in the browser only.",
};

/**
 * The learner L1 redesign, to try before it is built (COR-92, step 1).
 * Development builds only: nothing here is saved, and it is not a page anybody
 * using the product should find.
 */
export default function LearnerPrototypePage() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <LearnerPrototype />;
}
