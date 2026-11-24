import { type Prisma } from "@corelearn/database";

import { forbidden } from "../common/api-error.js";

/**
 * The courses somebody teaches, as a filter on a course.
 *
 * Paired with `RequestContext.teacherId()`: null there means every course, so
 * callers spread this only when there is somebody to filter by.
 */
export function taughtBy(teacherId: string): Prisma.CourseWhereInput {
  return { instructors: { some: { userId: teacherId } } };
}

/** As `taughtBy`, or no filter at all when the request sees everything. */
export function coursesFor(teacherId: string | null): Prisma.CourseWhereInput {
  return teacherId === null ? {} : taughtBy(teacherId);
}

/**
 * Refuses unless the course is one the teacher teaches. A 403 rather than a
 * 404: the course exists, and saying otherwise to somebody who can see it in
 * the catalogue would be a lie that confuses more than it protects.
 */
export async function assertTeaches(
  tx: Prisma.TransactionClient,
  teacherId: string | null,
  courseId: string,
): Promise<void> {
  if (teacherId === null) return;
  const taught = await tx.course.count({
    where: { id: courseId, ...taughtBy(teacherId) },
  });
  if (taught === 0) throw forbidden();
}
