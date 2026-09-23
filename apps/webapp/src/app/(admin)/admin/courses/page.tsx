import type { Metadata } from "next";

import { AdminCourses } from "@/features/admin/admin-courses";

export const metadata: Metadata = {
  title: "Courses",
  description: "Everything your organisation has built, published or not.",
};

export default function AdminCoursesPage() {
  return <AdminCourses />;
}
