import type { ReactNode } from "react";

import { LessonStage } from "@/features/player/lesson-stage";

/**
 * Round every lesson of a course, and kept from one to the next, so a video
 * in full screen stays there when Next opens another. DECISIONS 325.
 */
export default function LearnLayout({ children }: { children: ReactNode }) {
  return <LessonStage>{children}</LessonStage>;
}
