import type { Metadata } from "next";

import { AdminGamification } from "@/features/admin/config/admin-gamification";

export const metadata: Metadata = {
  title: "Gamification",
  description: "Points, levels and badges — and whether any of it is shown.",
};

export default function AdminGamificationPage() {
  return <AdminGamification />;
}
