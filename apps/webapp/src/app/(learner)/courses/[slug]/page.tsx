import type { Metadata } from "next";

import { CourseOverview } from "@/features/course/course-overview";

export const metadata: Metadata = {
  title: "Course",
  description: "What the course covers, how long it takes, and where you are in it.",
};

export default async function CoursePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <CourseOverview slug={slug} />;
}
