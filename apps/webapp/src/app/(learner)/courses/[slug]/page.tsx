import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Course",
  description: "What the course covers, how long it takes, and where you are in it.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Course"
      description="What the course covers, how long it takes, and where you are in it."
      milestone="M4"
    />
  );
}
