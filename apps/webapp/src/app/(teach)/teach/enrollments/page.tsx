import type { Metadata } from "next";

import { AdminEnrollments } from "@/features/admin/people/admin-enrollments";

export const metadata: Metadata = {
  title: "Enrollments",
  description: "Who is on what, and how it got there.",
};

export default function TeachEnrollmentsPage() {
  return <AdminEnrollments />;
}
