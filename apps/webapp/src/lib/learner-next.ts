import type { Route } from "next";
import type { Certificate, EnrolledCourse, NextAction } from "@corelearn/contracts";

import { courseHref, type CourseOriginKey } from "@/features/course/course-origin";

/**
 * Where a course's one button goes, and what it says. Home, My learning and
 * the finish dialog all ask here, so they cannot send the learner to
 * different places.
 */

export const NEXT_ACTION_LABELS: Record<NextAction, string> = {
  START: "Start",
  RESUME: "Resume",
  SIGN: "Sign",
  BOOK: "Book",
  JOIN: "Join",
  // Not "Renew": a learner cannot take a finished course again alone yet, so
  // the button opens it and says no more than that (DECISIONS 320, 322).
  RENEW: "See course",
};

/**
 * What to do about a certificate that is about to run out.
 *
 * Finishing the course again while the certificate still counts gives no new
 * one (DECISIONS 312, 324), so both say to wait. A finished course has to be
 * reopened by an administrator first (320); any other action means it has been.
 */
export function renewalAdvice(action: NextAction): string {
  return action === "RENEW"
    ? "Once it expires, ask your administrator to reopen the course."
    : "To get a new one, finish the course after this one expires.";
}

/**
 * A started course opens the lesson to resume (DECISIONS 322, which changes
 * 275 for resuming only). The first time, and to renew, the course home comes
 * first: the shape of the course before any lesson, and its breadcrumb goes
 * back to `from` (DECISIONS 318).
 */
export function nextHref(
  item: EnrolledCourse,
  action: NextAction | "REVIEW",
  from: CourseOriginKey,
): Route {
  if (action === "RESUME" && item.nextUnitId !== null) {
    return `/learn/${item.course.slug}/${item.nextUnitId}` as Route;
  }
  return courseHref(item.course.slug, from);
}

/** For lists that are not the To do list, where the API sends no `nextAction`. */
export function actionOf(item: EnrolledCourse): NextAction | "REVIEW" {
  if (item.enrollment.status === "COMPLETED") return "REVIEW";
  return item.enrollment.progressPercent > 0 || item.enrollment.status === "IN_PROGRESS"
    ? "RESUME"
    : "START";
}

/**
 * The courses whose certificate has run out, by course id, with when it did.
 * Only the newest certificate for a course counts, so one earned again is not
 * expired.
 */
export function expiredCourses(
  certificates: readonly Certificate[],
  now: Date,
): Map<string, Date> {
  const newest = new Map<string, Certificate>();
  for (const certificate of certificates) {
    if (certificate.courseId === null) continue;
    const seen = newest.get(certificate.courseId);
    if (!seen || seen.issuedAt < certificate.issuedAt) {
      newest.set(certificate.courseId, certificate);
    }
  }

  const expired = new Map<string, Date>();
  for (const [courseId, certificate] of newest) {
    if (certificate.expiresAt === null) continue;
    const expiresAt = new Date(certificate.expiresAt);
    if (expiresAt.getTime() <= now.getTime()) expired.set(courseId, expiresAt);
  }
  return expired;
}
