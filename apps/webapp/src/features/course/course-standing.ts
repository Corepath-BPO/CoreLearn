import type { Course } from "@corelearn/contracts";

/**
 * How somebody stands with a course, which decides its one button.
 *
 * - `enrolled`: Start, Continue or Review.
 * - `preview`: they build courses and are not on this one. Its lessons open
 *   for them and nothing is recorded (DECISIONS 200), so they are not offered
 *   a button that would put them on it.
 * - `join`: a learner who may add it themselves.
 * - `assigned`: a learner who may not, so no button that could only fail
 *   (DECISIONS 286).
 * - `unknown`: not all of it has loaded. Nothing is offered on a guess.
 */
export type CourseStanding = "enrolled" | "preview" | "join" | "assigned" | "unknown";

export function courseStanding(input: {
  course: Pick<Course, "status" | "visibility">;
  /** Undefined until it is known. */
  isEnrolled: boolean | undefined;
  buildsCourses: boolean | undefined;
  selfEnrolmentEnabled: boolean | undefined;
}): CourseStanding {
  if (input.isEnrolled === undefined) return "unknown";
  if (input.isEnrolled) return "enrolled";
  if (input.buildsCourses === undefined) return "unknown";
  if (input.buildsCourses) return "preview";
  // The API lets a learner join only a published course in the catalog.
  if (input.course.status !== "PUBLISHED" || input.course.visibility !== "CATALOG") {
    return "assigned";
  }
  if (input.selfEnrolmentEnabled === undefined) return "unknown";
  return input.selfEnrolmentEnabled ? "join" : "assigned";
}
