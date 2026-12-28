import { type Prisma } from "@corelearn/database";

import { forbidden, notFound } from "../common/api-error.js";
import { type SessionContext } from "../tenancy/request-context.js";
import { abilityFor, asCourse } from "./permissions.js";

/**
 * Whether this person may edit this course, or null when there is no such
 * course.
 *
 * `course:edit` on the permission list says an instructor has an Edit
 * button. Whether they may use it on *this* course is a question about the
 * object — only the courses they teach — and this is where it is asked, for
 * the builder, the quiz editor and the course's own admin reads alike.
 */
export async function canEditCourse(
  tx: Prisma.TransactionClient,
  session: Pick<SessionContext, "userId" | "role">,
  courseId: string,
): Promise<boolean | null> {
  const course = await tx.course.findUnique({
    where: { id: courseId },
    select: { instructors: { select: { userId: true } } },
  });
  if (!course) return null;

  const ability = abilityFor({ id: session.userId, role: session.role });
  return ability.can(
    "edit",
    asCourse({ instructorIds: course.instructors.map((link) => link.userId) }),
  );
}

/** As `canEditCourse`, refusing: a 404 for no course, a 403 for not yours. */
export async function assertCanEditCourse(
  tx: Prisma.TransactionClient,
  session: Pick<SessionContext, "userId" | "role">,
  courseId: string,
): Promise<void> {
  const may = await canEditCourse(tx, session, courseId);
  if (may === null) throw notFound("That course");
  if (!may) throw forbidden();
}
