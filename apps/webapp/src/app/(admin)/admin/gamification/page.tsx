import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Gamification",
  description: "Points, badges and leaderboard settings.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Gamification"
      description="Points, badges and leaderboard settings."
      milestone="M8"
    />
  );
}
