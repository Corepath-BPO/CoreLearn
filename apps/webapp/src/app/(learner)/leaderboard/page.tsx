import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Leaderboard",
  description: "How your team is doing, if you have opted in.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Leaderboard"
      description="How your team is doing, if you have opted in."
      milestone="M6"
    />
  );
}
