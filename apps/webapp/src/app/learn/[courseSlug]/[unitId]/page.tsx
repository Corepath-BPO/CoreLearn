import type { Metadata } from "next";

import { LessonPlayer } from "@/features/player/lesson-player";

export const metadata: Metadata = {
  title: "Lesson",
  description: "Work through a lesson.",
};

/**
 * The player sits outside the learner shell on purpose: it is a focus surface,
 * and a global nav bar competes with the thing the learner came here to do.
 * Its own header carries the way back to the course and the progress bar.
 */
export default async function LessonPage({
  params,
}: {
  params: Promise<{ courseSlug: string; unitId: string }>;
}) {
  const { courseSlug, unitId } = await params;
  return <LessonPlayer courseSlug={courseSlug} unitId={unitId} />;
}
