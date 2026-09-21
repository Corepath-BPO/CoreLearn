import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Learning paths",
  description: "Courses grouped into a route worth following.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Learning paths"
      description="Courses grouped into a route worth following."
      milestone="M6"
    />
  );
}
