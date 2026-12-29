import { Injectable } from "@nestjs/common";
import { nextUnitOf, quizIdsOf, rollUpEnrollment } from "@corelearn/contracts";
import { type Prisma } from "@corelearn/database";

import { CourseFinish } from "./course-finish.service.js";
import { unreadyUnitIds } from "./unit-readiness.js";

/**
 * Recomputing an enrolment from the progress underneath it.
 *
 * `Enrollment.progressPercent`, `minutesRemaining` and `unitsRemaining` are
 * stored rather than derived on read, because a learner's home page shows a
 * dozen enrolments and walking every course outline to render a card is
 * absurd. Stored values drift, though — so every write that can change them
 * goes through here, inside the caller's transaction, and a test asserts the
 * stored numbers agree with the outline.
 *
 * It is deliberately not a Prisma hook or middleware. Which writes affect an
 * enrolment is a domain question, and burying it in a hook makes the answer
 * invisible at the call sites that need to know.
 */

export type RollupOutcome = {
  /** True when this recomputation is what finished the course. */
  justCompleted: boolean;
  unitsTotal: number;
  unitsCompleted: number;
  /** Sum of estimates on units already finished. Drives the weekly goal. */
  minutesDone: number;
};

/** Where Continue goes, and what it is called. */
export type NextUnit = { id: string; title: string };

@Injectable()
export class EnrollmentRollup {
  constructor(private readonly finish: CourseFinish) {}

  /**
   * Recalculates one enrolment and writes it back.
   *
   * Runs inside a transaction the caller opened, so the recalculation and the
   * change that prompted it commit together — otherwise a crash between the
   * two leaves an enrolment claiming a learner has three units left when they
   * have two.
   */
  async recompute(
    tx: Prisma.TransactionClient,
    enrollmentId: string,
    now: Date = new Date(),
  ): Promise<RollupOutcome> {
    const enrollment = await tx.enrollment.findUniqueOrThrow({
      where: { id: enrollmentId },
      select: {
        id: true,
        courseId: true,
        status: true,
        completedAt: true,
        dueAt: true,
        course: { select: { completionRule: true } },
      },
    });

    /*
     * Only the lessons a learner can see. One an author has added to a live
     * course but not filled in yet is hidden from learners until it is
     * (`unit-readiness.ts`), so it is not one more lesson they have left —
     * counting it would hold every in-progress course short of 100% for as long
     * as the author takes. DECISIONS 233.
     */
    const [allUnits, unready] = await Promise.all([
      tx.unit.findMany({
        where: { section: { courseId: enrollment.courseId } },
        select: {
          id: true,
          estimatedMinutes: true,
          type: true,
          section: { select: { order: true } },
          order: true,
          countsTowardCompletion: true,
          quiz: { select: { id: true, passMark: true } },
        },
        orderBy: [{ section: { order: "asc" } }, { order: "asc" }],
      }),
      unreadyUnitIds(tx, [enrollment.courseId]),
    ]);
    const units = allUnits.filter((unit) => !unready.has(unit.id));

    const progress = await tx.unitProgress.findMany({
      where: { enrollmentId },
      select: { unitId: true, status: true },
    });

    /*
     * The arithmetic is shared with the mock, so the demo and the server
     * agree on when a course is finished (DECISIONS 288): progress rounded but
     * never 0% once started nor 100% before finished, the course's completion
     * rule, and finished staying finished until a reset clears the date.
     */
    const rollupUnits = units.map((unit) => ({
      id: unit.id,
      estimatedMinutes: unit.estimatedMinutes,
      quizId: unit.quiz?.id ?? null,
      countsTowardCompletion: unit.countsTowardCompletion,
    }));
    const rollup = rollUpEnrollment({
      units: rollupUnits,
      completedUnitIds: new Set(
        progress.filter((row) => row.status === "COMPLETED").map((row) => row.unitId),
      ),
      passedQuizIds: await this.passedQuizIds(tx, enrollmentId, quizIdsOf(rollupUnits)),
      completionRule: enrollment.course.completionRule,
      finishedBefore: enrollment.completedAt !== null,
      started: progress.length > 0,
      dueAt: enrollment.dueAt,
      now,
    });
    const { justCompleted } = rollup;

    /*
     * Set once. Re-finishing a course a learner already finished must not move
     * the date on their certificate. Two writes can both have read it as
     * unfinished, though: the second waits here for the first, then finds the
     * date set and changes nothing, so one finish is awarded once.
     */
    const { count: finishes } = justCompleted
      ? await tx.enrollment.updateMany({
          where: { id: enrollmentId, completedAt: null },
          data: { completedAt: now },
        })
      : { count: 0 };

    await tx.enrollment.update({
      where: { id: enrollmentId },
      data: {
        progressPercent: rollup.progressPercent,
        minutesRemaining: rollup.minutesRemaining,
        unitsRemaining: rollup.unitsRemaining,
        status: rollup.status,
      },
    });

    // The points and the certificate, decided here and nowhere else, so that
    // every write that can finish a course earns them. DECISIONS 232.
    if (finishes > 0) await this.finish.award(tx, { enrollmentId, now });

    return {
      justCompleted,
      unitsTotal: rollup.unitsTotal,
      unitsCompleted: rollup.unitsCompleted,
      minutesDone: rollup.minutesDone,
    };
  }

  /**
   * Which of these quizzes the enrolment's learner has a passing attempt at.
   * Asked whatever the course's rule, as it always was; a course with no
   * quizzes needs no query.
   */
  private async passedQuizIds(
    tx: Prisma.TransactionClient,
    enrollmentId: string,
    quizIds: string[],
  ): Promise<Set<string>> {
    if (quizIds.length === 0) return new Set();

    const enrollment = await tx.enrollment.findUniqueOrThrow({
      where: { id: enrollmentId },
      select: { userId: true },
    });

    const passed = await tx.quizAttempt.findMany({
      where: { quizId: { in: quizIds }, userId: enrollment.userId, passed: true },
      select: { quizId: true },
      distinct: ["quizId"],
    });

    return new Set(passed.map((row) => row.quizId));
  }

  /** `nextUnits` for one enrolment. */
  async nextUnit(
    tx: Prisma.TransactionClient,
    enrollmentId: string,
    courseId: string,
  ): Promise<NextUnit | null> {
    const next = await this.nextUnits(tx, [{ id: enrollmentId, courseId }]);
    return next.get(enrollmentId) ?? null;
  }

  /**
   * The next lesson each of these learners should open, by enrolment:
   * `nextUnitOf`, among the lessons they can see. One still being written is
   * not "next up" (DECISIONS 233). Left out when there is nothing left to do.
   */
  async nextUnits(
    tx: Prisma.TransactionClient,
    enrollments: readonly { id: string; courseId: string }[],
  ): Promise<Map<string, NextUnit>> {
    const courseIds = [...new Set(enrollments.map((row) => row.courseId))];
    const enrollmentIds = enrollments.map((row) => row.id);

    const [units, completed, unready, rows, passes] = await Promise.all([
      tx.unit.findMany({
        where: { section: { courseId: { in: courseIds } } },
        select: {
          id: true,
          title: true,
          section: { select: { courseId: true } },
          quiz: { select: { id: true } },
        },
        orderBy: [{ section: { order: "asc" } }, { order: "asc" }],
      }),
      tx.unitProgress.findMany({
        where: { enrollmentId: { in: enrollmentIds }, status: "COMPLETED" },
        select: { enrollmentId: true, unitId: true },
      }),
      unreadyUnitIds(tx, courseIds),
      tx.enrollment.findMany({
        where: { id: { in: enrollmentIds } },
        select: { id: true, courseId: true, userId: true, completedAt: true },
      }),
      tx.quizAttempt.findMany({
        where: {
          passed: true,
          user: { enrollments: { some: { id: { in: enrollmentIds } } } },
          quiz: { unit: { section: { courseId: { in: courseIds } } } },
        },
        select: { userId: true, quizId: true },
        distinct: ["userId", "quizId"],
      }),
    ]);

    const unitsByCourse = new Map<string, (NextUnit & { quizId: string | null })[]>();
    for (const unit of units) {
      if (unready.has(unit.id)) continue;
      const list = unitsByCourse.get(unit.section.courseId) ?? [];
      list.push({ id: unit.id, title: unit.title, quizId: unit.quiz?.id ?? null });
      unitsByCourse.set(unit.section.courseId, list);
    }

    const doneByEnrollment = setsBy(completed, (row) => [row.enrollmentId, row.unitId]);
    const passedByUser = setsBy(passes, (row) => [row.userId, row.quizId]);

    return new Map(
      rows.flatMap((row) => {
        const unit = nextUnitOf({
          units: unitsByCourse.get(row.courseId) ?? [],
          completedUnitIds: doneByEnrollment.get(row.id) ?? new Set(),
          passedQuizIds: passedByUser.get(row.userId) ?? new Set(),
          finished: row.completedAt !== null,
        });
        return unit ? [[row.id, { id: unit.id, title: unit.title }] as const] : [];
      }),
    );
  }
}

/** The second of each pair, gathered under the first. */
function setsBy<T>(
  rows: readonly T[],
  pair: (row: T) => [string, string],
): Map<string, Set<string>> {
  const sets = new Map<string, Set<string>>();
  for (const row of rows) {
    const [key, value] = pair(row);
    sets.set(key, (sets.get(key) ?? new Set<string>()).add(value));
  }
  return sets;
}
