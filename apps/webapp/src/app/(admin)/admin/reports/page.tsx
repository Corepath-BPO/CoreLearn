import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Reports",
  description: "Completion, progress and groups — with somewhere to go next.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Reports"
      description="Completion, progress and groups — with somewhere to go next."
      milestone="M8"
    />
  );
}
