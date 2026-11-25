import { Injectable } from "@nestjs/common";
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

    const statusByUnit = new Map(progress.map((row) => [row.unitId, row.status]));
    const isDone = (unitId: string) => statusByUnit.get(unitId) === "COMPLETED";

    const unitsTotal = units.length;
    const completed = units.filter((unit) => isDone(unit.id));
    const remaining = units.filter((unit) => !isDone(unit.id));

    const minutesRemaining = remaining.reduce(
      (sum, unit) => sum + unit.estimatedMinutes,
      0,
    );
    const minutesDone = completed.reduce((sum, unit) => sum + unit.estimatedMinutes, 0);

    /*
     * Rounded rather than floored. A learner who has finished nineteen of
     * twenty units should not be shown 95% — they should, but the case that
     * matters is the other end: flooring makes the last unit of a long course
     * jump from 99% to 100% while every earlier one moves by a visible
     * amount. Rounding keeps the bar honest, and the two special cases below
     * keep it from lying at the ends.
     */
    let progressPercent =
      unitsTotal === 0 ? 0 : Math.round((completed.length / unitsTotal) * 100);

    // Never show 0% once started.
    if (progressPercent === 0 && completed.length > 0) progressPercent = 1;

    const allUnitsDone = unitsTotal > 0 && remaining.length === 0;
    const quizzesPassed = await this.allQuizzesPassed(tx, enrollmentId, units);

    /*
     * Finished stays finished. Somebody who completed the course completed the
     * course that existed then — they hold its certificate, dated that day —
     * and a lesson added afterwards is something new to look at, not a reason
     * to put them back to "in progress". Only a reset (which clears
     * `completedAt` first) starts them again. DECISIONS 233.
     */
    const finishedBefore = enrollment.completedAt !== null;

    const finished =
      finishedBefore ||
      (allUnitsDone &&
        (enrollment.course.completionRule === "ALL_UNITS" || quizzesPassed));

    /*
     * 100% is reserved for finished, and only finished.
     *
     * Every unit of a course can be complete while the course is not, because
     * ALL_UNITS_AND_PASS_QUIZZES also wants a passing attempt. Showing a full
     * bar next to "In progress" is the worst of both: the learner has no idea
     * what is left and no reason to believe the number.
     */
    if (progressPercent >= 100 && !finished) progressPercent = 99;

    const justCompleted = finished && enrollment.completedAt === null;

    const status = this.statusFor({
      finished,
      started: completed.length > 0 || progress.length > 0,
      dueAt: enrollment.dueAt,
      now,
    });

    await tx.enrollment.update({
      where: { id: enrollmentId },
      data: {
        progressPercent: finished ? 100 : progressPercent,
        minutesRemaining,
        unitsRemaining: remaining.length,
        status,
        // Set once. Re-finishing a course a learner already finished must not
        // move the date on their certificate.
        completedAt: justCompleted ? now : enrollment.completedAt,
      },
    });

    // The points and the certificate, decided here and nowhere else, so that
    // every write that can finish a course earns them. DECISIONS 232.
    if (justCompleted) await this.finish.award(tx, { enrollmentId, now });

    return {
      justCompleted,
      unitsTotal,
      unitsCompleted: completed.length,
      minutesDone,
    };
  }

  /**
   * Whether every quiz in the course has a passing attempt.
   *
   * Only asked when the course's completion rule needs it. A course with no
   * quizzes passes trivially, which is the right answer rather than an edge
   * case — "and pass the quizzes" is satisfied by there being none.
   */
  private async allQuizzesPassed(
    tx: Prisma.TransactionClient,
    enrollmentId: string,
    units: { quiz: { id: string } | null }[],
  ): Promise<boolean> {
    const quizIds = units
      .map((unit) => unit.quiz?.id)
      .filter((id): id is string => id !== undefined);

    if (quizIds.length === 0) return true;

    const enrollment = await tx.enrollment.findUniqueOrThrow({
      where: { id: enrollmentId },
      select: { userId: true },
    });

    const passed = await tx.quizAttempt.findMany({
      where: { quizId: { in: quizIds }, userId: enrollment.userId, passed: true },
      select: { quizId: true },
      distinct: ["quizId"],
    });

    return passed.length === quizIds.length;
  }

  private statusFor(input: {
    finished: boolean;
    started: boolean;
    dueAt: Date | null;
    now: Date;
  }): "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE" {
    if (input.finished) return "COMPLETED";

    /*
     * Overdue beats in-progress and beats not-started. A learner who has not
     * opened a course that was due last week is overdue, not "not started" —
     * the whole point of the status is that it is the one thing the row needs
     * to say.
     */
    if (input.dueAt !== null && input.dueAt < input.now) return "OVERDUE";

    return input.started ? "IN_PROGRESS" : "NOT_STARTED";
  }

  /**
   * The next unit a learner should open: the first in outline order they have
   * not finished. Null when the course is complete.
   */
  async nextUnit(
    tx: Prisma.TransactionClient,
    enrollmentId: string,
    courseId: string,
  ): Promise<{ id: string; title: string } | null> {
    const [units, progress, unready] = await Promise.all([
      tx.unit.findMany({
        where: { section: { courseId } },
        select: { id: true, title: true },
        orderBy: [{ section: { order: "asc" } }, { order: "asc" }],
      }),
      tx.unitProgress.findMany({
        where: { enrollmentId, status: "COMPLETED" },
        select: { unitId: true },
      }),
      unreadyUnitIds(tx, [courseId]),
    ]);

    const done = new Set(progress.map((row) => row.unitId));
    return units.find((unit) => !done.has(unit.id) && !unready.has(unit.id)) ?? null;
  }
}
