import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Certificates",
  description: "Everything you have earned, and what is expiring.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Certificates"
      description="Everything you have earned, and what is expiring."
      milestone="M5"
    />
  );
}
