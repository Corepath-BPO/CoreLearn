import { notFound } from "next/navigation";
import type { ReactNode } from "react";

/**
 * The design-system pages are for building CoreLearn, not for using it. A
 * production build serves them as a 404, for everybody (DECISIONS 295):
 * they render made-up people and organisations, and nothing about them is
 * meant to be found at a real organisation's address.
 */
export default function DevLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === "production") notFound();
  return children;
}
