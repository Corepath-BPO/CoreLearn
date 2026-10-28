import type { Metadata } from "next";

import { Settings } from "@/features/settings/settings";

export const metadata: Metadata = {
  title: "Your preferences",
  description: "How this behaves for you.",
};

/** The same preferences as /settings, without leaving the instructor area. */
export default function TeachPreferencesPage() {
  return <Settings title="Your preferences" />;
}
