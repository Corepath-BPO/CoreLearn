import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Certificates",
  description: "Templates, and everything issued.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Certificates"
      description="Templates, and everything issued."
      milestone="M8"
    />
  );
}
