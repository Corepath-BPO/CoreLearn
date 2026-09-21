import type { Metadata } from "next";

import { Settings } from "@/features/settings/settings";

export const metadata: Metadata = {
  title: "Settings",
  description: "How CoreLearn behaves for you.",
};

export default function SettingsPage() {
  return <Settings />;
}
