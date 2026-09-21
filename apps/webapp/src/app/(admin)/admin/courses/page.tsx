import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Courses",
  description: "Every course, in every state.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Courses"
      description="Every course, in every state."
      milestone="M7"
    />
  );
}
