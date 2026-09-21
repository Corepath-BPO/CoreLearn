import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Group",
  description: "Members, assigned courses and auto-enrolment.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Group"
      description="Members, assigned courses and auto-enrolment."
      milestone="M8"
    />
  );
}
