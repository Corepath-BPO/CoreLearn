import type { Metadata } from "next";

import { CourseBuilder } from "@/features/admin/builder/course-builder";

export const metadata: Metadata = {
  title: "Course builder",
  description: "Sections, lessons and everything the course needs before it goes live.",
};

/** The first value of a query parameter, however many times it was given. */
function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default async function TeachCourseBuilderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const lesson = first(query.lesson);
  const view = first(query.view);
  const block = first(query.block);
  return (
    <CourseBuilder
      courseId={id}
      // Read here rather than with useSearchParams, so nothing below has to
      // sit in a Suspense boundary to open the lesson the link was for.
      initialQuery={{
        ...(lesson === undefined ? {} : { lesson }),
        ...(view === undefined ? {} : { view }),
        ...(block === undefined ? {} : { block }),
      }}
    />
  );
}
