import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Achievements",
  description: "Points, level, badges and your weekly streak.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Achievements"
      description="Points, level, badges and your weekly streak."
      milestone="M6"
    />
  );
}
