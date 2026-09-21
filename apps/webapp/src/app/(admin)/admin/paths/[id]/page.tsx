import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Path builder",
  description: "Order the courses in a path.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Path builder"
      description="Order the courses in a path."
      milestone="M8"
    />
  );
}
