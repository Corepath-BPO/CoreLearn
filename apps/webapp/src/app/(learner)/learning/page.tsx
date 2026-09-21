import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "My learning",
  description: "Everything assigned to you, and everything you started.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="My learning"
      description="Everything assigned to you, and everything you started."
      milestone="M4"
    />
  );
}
