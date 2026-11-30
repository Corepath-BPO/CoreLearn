import {
  EnrolledCourseSchema,
  EnrollmentSchema,
  UnitProgressSchema,
  type EnrolledCourse,
  type Enrollment,
  type UnitProgress,
} from "@corelearn/contracts";

import { iso, isoOrNull } from "../common/mappers.js";
import { COURSE_SUMMARY_SELECT, toCourseSummary } from "../courses/course.mappers.js";

export const ENROLLMENT_SELECT = {
  id: true,
  tenantId: true,
  userId: true,
  courseId: true,
  source: true,
  status: true,
  progressPercent: true,
  minutesRemaining: true,
  unitsRemaining: true,
  dueAt: true,
  enrolledAt: true,
  completedAt: true,
  lastUnitId: true,
  lastPositionSeconds: true,
} as const;

export type EnrollmentRow = {
  id: string;
  tenantId: string;
  userId: string;
  courseId: string;
  source: Enrollment["source"];
  status: Enrollment["status"];
  progressPercent: number;
  minutesRemaining: number;
  unitsRemaining: number;
  dueAt: Date | null;
  enrolledAt: Date;
  completedAt: Date | null;
  lastUnitId: string | null;
  lastPositionSeconds: number;
};

export function toEnrollment(row: EnrollmentRow): Enrollment {
  return EnrollmentSchema.parse({
    id: row.id,
    tenantId: row.tenantId,
    userId: row.userId,
    courseId: row.courseId,
    source: row.source,
    status: row.status,
    progressPercent: row.progressPercent,
    minutesRemaining: row.minutesRemaining,
    unitsRemaining: row.unitsRemaining,
    dueAt: isoOrNull(row.dueAt),
    enrolledAt: iso(row.enrolledAt),
    completedAt: isoOrNull(row.completedAt),
    lastUnitId: row.lastUnitId,
    lastPositionSeconds: row.lastPositionSeconds,
  });
}

export const UNIT_PROGRESS_SELECT = {
  enrollmentId: true,
  unitId: true,
  status: true,
  positionSeconds: true,
  blockPositions: true,
  blockWatched: true,
  completedAt: true,
} as const;

export type UnitProgressRow = {
  enrollmentId: string;
  unitId: string;
  status: UnitProgress["status"];
  positionSeconds: number;
  /** jsonb: block id to seconds. */
  blockPositions: unknown;
  /** jsonb: block id to seconds credited as watched. */
  blockWatched: unknown;
  completedAt: Date | null;
};

export function toUnitProgress(row: UnitProgressRow): UnitProgress {
  return UnitProgressSchema.parse({
    enrollmentId: row.enrollmentId,
    unitId: row.unitId,
    status: row.status,
    positionSeconds: row.positionSeconds,
    blockPositions: row.blockPositions ?? {},
    blockWatched: row.blockWatched ?? {},
    completedAt: isoOrNull(row.completedAt),
  });
}

export { COURSE_SUMMARY_SELECT };

/**
 * An enrolment joined to its course, with where "Continue" goes.
 *
 * This is what nearly every learner screen wants, and the reason it exists as
 * one shape: Home shows a dozen of these, and a version that fetched the
 * course separately would fire a request per card.
 */
export function toEnrolledCourse(input: {
  enrollment: EnrollmentRow;
  course: Parameters<typeof toCourseSummary>[0];
  nextUnit: { id: string; title: string } | null;
}): EnrolledCourse {
  return EnrolledCourseSchema.parse({
    enrollment: toEnrollment(input.enrollment),
    course: toCourseSummary(input.course),
    nextUnitTitle: input.nextUnit?.title ?? null,
    nextUnitId: input.nextUnit?.id ?? null,
  });
}
