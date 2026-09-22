import type { Metadata } from "next";

import { AdminGrading } from "@/features/admin/delivery/admin-grading";

export const metadata: Metadata = {
  title: "Grading",
  description: "Work waiting for a person to read it.",
};

export default function AdminGradingPage() {
  return <AdminGrading />;
}
