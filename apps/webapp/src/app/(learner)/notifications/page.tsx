import type { Metadata } from "next";

import { Notifications } from "@/features/notifications/notifications";

export const metadata: Metadata = {
  title: "Notifications",
  description: "Assignments, due dates and anything you have earned.",
};

export default function NotificationsPage() {
  return <Notifications />;
}
