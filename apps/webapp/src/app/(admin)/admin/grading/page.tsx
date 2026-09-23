import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Grading",
  description: "Submissions waiting on you.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Grading"
      description="Submissions waiting on you."
      milestone="M8"
    />
  );
}
