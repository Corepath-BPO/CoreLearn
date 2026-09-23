import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Notifications",
  description: "Everything CoreLearn has told you.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Notifications"
      description="Everything CoreLearn has told you."
      milestone="M6"
      note="The popover in the top bar is already live — this is the full page version."
    />
  );
}
