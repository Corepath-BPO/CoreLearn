import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Settings",
  description: "Organization profile, branding and notifications.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Settings"
      description="Organization profile, branding and notifications."
      milestone="M8"
    />
  );
}
