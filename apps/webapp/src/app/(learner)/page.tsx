import type { Metadata } from "next";

import { LearnerHome } from "@/features/home/learner-home";

export const metadata: Metadata = {
  title: "Home",
  description: "What to do next.",
};

/**
 * A thin server component that renders the client screen; data arrives through
 * the hooks. Server-side prefetching gets revisited when HttpApiClient lands.
 */
export default function HomePage() {
  return <LearnerHome />;
}
