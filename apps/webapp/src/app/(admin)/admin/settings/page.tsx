import type { Metadata } from "next";

import { AdminSettings } from "@/features/admin/config/admin-settings";

export const metadata: Metadata = {
  title: "Settings",
  description: "How CoreLearn works for everyone in this organisation.",
};

export default function AdminSettingsPage() {
  return <AdminSettings />;
}
