import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Settings",
  description: "Your profile, password, notifications and motion preferences.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Settings"
      description="Your profile, password, notifications and motion preferences."
      milestone="M6"
    />
  );
}
