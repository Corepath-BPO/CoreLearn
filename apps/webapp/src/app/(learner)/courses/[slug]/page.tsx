import type { Metadata } from "next";

import { CourseOverview } from "@/features/course/course-overview";

export const metadata: Metadata = {
  title: "Course",
  description: "What the course covers, how long it takes, and where you are in it.",
};

export default async function CoursePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { slug } = await params;
  const { from } = await searchParams;
  return (
    <CourseOverview slug={slug} from={typeof from === "string" ? from : undefined} />
  );
}
