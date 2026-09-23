import type { Metadata } from "next";

import { CourseBuilder } from "@/features/admin/builder/course-builder";

export const metadata: Metadata = {
  title: "Course builder",
  description: "Sections, lessons and everything the course needs before it goes live.",
};

export default async function CourseBuilderPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <CourseBuilder courseId={id} />;
}
