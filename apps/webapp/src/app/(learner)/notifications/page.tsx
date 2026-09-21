import type { Metadata } from "next";

import { Notifications } from "@/features/notifications/notifications";

export const metadata: Metadata = {
  title: "Notifications",
  description: "Everything CoreLearn has told you.",
};

export default function NotificationsPage() {
  return <Notifications />;
}
