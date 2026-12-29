import { type Prisma } from "@corelearn/database";
import { firstUnfinishedUnitId, lockedUnitIds } from "@corelearn/contracts";

import { canEditCourse } from "../auth/course-access.js";
import { lessonLocked, notAllowed, notFound } from "../common/api-error.js";
import { type SessionContext } from "../tenancy/request-context.js";
import { unreadyUnitIds } from "./unit-readiness.js";

/**
 * Which lessons of a course are still locked for one learner. DECISIONS 267.
 *
 * Only a course whose lessons open in order (`lessonsInOrder`) locks
 * anything, and only for somebody enrolled on it: an author previewing a
 * course sees all of it. The rule itself is `lockedUnitIds` in the
 * contracts, which the mock client shares, so the two cannot disagree.
 */
export type LessonLocks = {
  locked: ReadonlySet<string>;
  /** The lesson to finish next, which every locked one waits behind. */
  finishFirst: { unitId: string; title: string } | null;
};

export const NO_LOCKS: LessonLocks = { locked: new Set(), finishFirst: null };

export async function lessonLocks(
  tx: Prisma.TransactionClient,
  input: { courseId: string; enrollmentId: string },
): Promise<LessonLocks> {
  const course = await tx.course.findUnique({
    where: { id: input.courseId },
    select: { lessonsInOrder: true },
  });
  if (!course?.lessonsInOrder) return NO_LOCKS;

  const units = await tx.unit.findMany({
    where: { section: { courseId: input.courseId } },
    select: { id: true, title: true },
    orderBy: [{ section: { order: "asc" } }, { order: "asc" }],
  });
  const unready = await unreadyUnitIds(tx, [input.courseId]);
  const done = await tx.unitProgress.findMany({
    where: { enrollmentId: input.enrollmentId, status: "COMPLETED" },
    select: { unitId: true },
  });

  // A lesson still being written is not in the learner's course, so it holds
  // nothing up. DECISIONS 233.
  const ordered = units.filter((unit) => !unready.has(unit.id));
  const completed = new Set(done.map((row) => row.unitId));
  const firstId = firstUnfinishedUnitId(
    ordered.map((unit) => unit.id),
    completed,
  );
  const first = ordered.find((unit) => unit.id === firstId);

  return {
    locked: lockedUnitIds(
      ordered.map((unit) => unit.id),
      completed,
    ),
    finishFirst: first ? { unitId: first.id, title: first.title } : null,
  };
}

/**
 * Refuses whatever is about to happen to a lesson that has not opened yet:
 * a quiz started or sent, work handed in, a survey answered.
 *
 * It says nothing about somebody who is not enrolled, so it is never the only
 * check: `assertMayOpenLesson` below asks that first, and a survey, which
 * nobody previews, asks for the enrolment itself.
 */
export async function assertLessonOpen(
  tx: Prisma.TransactionClient,
  input: { userId: string; unitId: string },
): Promise<void> {
  const unit = await tx.unit.findUnique({
    where: { id: input.unitId },
    select: { id: true, section: { select: { courseId: true } } },
  });
  // Nothing to check is not the same as nothing to refuse.
  if (!unit) throw notFound("That lesson");

  const enrollment = await tx.enrollment.findUnique({
    where: {
      userId_courseId: { userId: input.userId, courseId: unit.section.courseId },
    },
    select: { id: true },
  });
  if (!enrollment) return;

  const locks = await lessonLocks(tx, {
    courseId: unit.section.courseId,
    enrollmentId: enrollment.id,
  });
  if (locks.locked.has(unit.id)) {
    throw lessonLocked(locks.finishFirst?.title ?? null);
  }
}

/**
 * Refuses a lesson's quiz or assignment — reading it, taking it, handing work
 * in — to somebody who is not on the course, and to somebody who is while the
 * lesson has not opened yet. DECISIONS 283, 319.
 *
 * Holding the id is not a reason to be answered: the course detail gives the
 * ids out even where it withholds the content (315). The one exception is
 * somebody who may edit the course and is not on it. One who has joined it
 * waits for the lesson like anybody else, because taking the quiz or handing
 * work in is what they joined to do; only the brief is theirs to read either
 * way, through `assertMayReadBrief` below.
 */
export async function assertMayOpenLesson(
  tx: Prisma.TransactionClient,
  session: Pick<SessionContext, "userId" | "role">,
  unitId: string,
): Promise<void> {
  const unit = await tx.unit.findUnique({
    where: { id: unitId },
    select: { section: { select: { courseId: true } } },
  });
  if (!unit) throw notFound("That lesson");

  const enrolled = await tx.enrollment.count({
    where: { userId: session.userId, courseId: unit.section.courseId },
  });
  if (enrolled === 0 && !(await canEditCourse(tx, session, unit.section.courseId))) {
    throw notAllowed("Only people on the course can open this lesson.");
  }

  await assertLessonOpen(tx, { userId: session.userId, unitId });
}

/**
 * As `assertMayOpenLesson`, for reading an assignment's brief, which somebody
 * who may edit the course always can. They write it in the builder and read it
 * beside the work they are marking, and joining the course to try it as a
 * learner does not stop them doing either. DECISIONS 321.
 */
export async function assertMayReadBrief(
  tx: Prisma.TransactionClient,
  session: Pick<SessionContext, "userId" | "role">,
  unitId: string,
): Promise<void> {
  const unit = await tx.unit.findUnique({
    where: { id: unitId },
    select: { section: { select: { courseId: true } } },
  });
  if (!unit) throw notFound("That lesson");
  if (await canEditCourse(tx, session, unit.section.courseId)) return;

  await assertMayOpenLesson(tx, session, unitId);
}
