import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Catalog",
  description: "Courses you can take whenever you want.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Catalog"
      description="Courses you can take whenever you want."
      milestone="M6"
    />
  );
}
