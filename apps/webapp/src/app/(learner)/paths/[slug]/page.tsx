import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Learning path",
  description: "The journey through a path, step by step.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Learning path"
      description="The journey through a path, step by step."
      milestone="M6"
    />
  );
}
