import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Person",
  description: "One person's enrolments, certificates and activity.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Person"
      description="One person's enrolments, certificates and activity."
      milestone="M8"
    />
  );
}
