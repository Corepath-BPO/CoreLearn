import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Course builder",
  description: "Build a course the way you would write a page.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Course builder"
      description="Build a course the way you would write a page."
      milestone="M7"
    />
  );
}
