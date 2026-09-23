import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Notes",
  description: "Every note you have taken, grouped by course.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Notes"
      description="Every note you have taken, grouped by course."
      milestone="M6"
    />
  );
}
