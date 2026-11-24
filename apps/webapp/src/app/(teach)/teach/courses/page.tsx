import type { Metadata } from "next";

import { AdminCourses } from "@/features/admin/admin-courses";

export const metadata: Metadata = {
  title: "My courses",
  description: "The courses you teach, published or not.",
};

export default function TeachCoursesPage() {
  return <AdminCourses />;
}
