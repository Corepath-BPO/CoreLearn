import { type Prisma } from "@corelearn/database";
import { firstUnfinishedUnitId, lockedUnitIds } from "@corelearn/contracts";

import { lessonLocked } from "../common/api-error.js";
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
 * a quiz started or sent, work handed in, a survey answered. Somebody not
 * enrolled on the course is left to the checks that were already there.
 */
export async function assertLessonOpen(
  tx: Prisma.TransactionClient,
  input: { userId: string; unitId: string },
): Promise<void> {
  const unit = await tx.unit.findUnique({
    where: { id: input.unitId },
    select: { id: true, section: { select: { courseId: true } } },
  });
  if (!unit) return;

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
