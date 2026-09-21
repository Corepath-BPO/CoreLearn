import type { Metadata } from "next";

import { Achievements } from "@/features/achievements/achievements";

export const metadata: Metadata = {
  title: "Achievements",
  description: "Points, level, badges and your weekly streak.",
};

export default function AchievementsPage() {
  return <Achievements />;
}
