import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Users",
  description: "Everyone in the organization, and how they are doing.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Users"
      description="Everyone in the organization, and how they are doing."
      milestone="M8"
    />
  );
}
