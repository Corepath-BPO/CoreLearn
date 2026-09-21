import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Groups",
  description: "Teams, and what they are enrolled on automatically.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Groups"
      description="Teams, and what they are enrolled on automatically."
      milestone="M8"
    />
  );
}
