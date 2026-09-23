import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Dashboard",
  description: "What needs attention today, and how the organization is doing.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Dashboard"
      description="What needs attention today, and how the organization is doing."
      milestone="M7"
    />
  );
}
