import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Enrollments",
  description: "Put the right courses in front of the right people.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Enrollments"
      description="Put the right courses in front of the right people."
      milestone="M8"
    />
  );
}
