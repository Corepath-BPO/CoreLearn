import type { Metadata } from "next";

import { LeaderboardView } from "@/features/leaderboard/leaderboard";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "How your team is doing, if you have opted in.",
};

export default function LeaderboardPage() {
  return <LeaderboardView />;
}
