import type { Metadata } from "next";

import { PlannedScreen } from "@/components/planned-screen";

export const metadata: Metadata = {
  title: "Certificate",
  description: "A single certificate, ready to download or share.",
};

export default function Page() {
  return (
    <PlannedScreen
      title="Certificate"
      description="A single certificate, ready to download or share."
      milestone="M5"
    />
  );
}
