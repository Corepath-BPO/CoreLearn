import type { CompletionRule, EnrollmentStatus } from "./enums";

/**
 * How far through a course an enrolment is, from the progress underneath it.
 *
 * The API stores the answer on the enrolment (`EnrollmentRollup`) and the mock
 * keeps it in its store; both work it out here, so the demo and the real
 * server cannot disagree about when a course is finished. They did: the mock
 * ignored the course's completion rule, and called a course finished once
 * every lesson was, quiz passed or not. DECISIONS 288.
 *
 * Pure, so it can be tested on its own. The callers read the rows and write
 * the result back.
 */

export type RollupUnit = {
  id: string;
  estimatedMinutes: number;
  /** The unit's quiz, when it is a quiz. */
  quizId: string | null;
};

export type RollupInput = {
  /**
   * The lessons a learner can see, in outline order: without the ones still
   * being written, which are not one more lesson they have left. DECISIONS 233.
   */
  units: readonly RollupUnit[];
  completedUnitIds: ReadonlySet<string>;
  /** Quizzes this learner has a passing attempt at. */
  passedQuizIds: ReadonlySet<string>;
  completionRule: CompletionRule;
  /** Whether the enrolment already has a completion date. */
  finishedBefore: boolean;
  /** Whether the learner has begun: any progress at all. */
  started: boolean;
  dueAt: Date | null;
  now: Date;
};

export type Rollup = {
  finished: boolean;
  /** True when this recomputation is what finished the course. */
  justCompleted: boolean;
  status: Extract<
    EnrollmentStatus,
    "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE"
  >;
  progressPercent: number;
  minutesRemaining: number;
  /** Sum of estimates on units already finished. Drives the weekly goal. */
  minutesDone: number;
  unitsTotal: number;
  unitsCompleted: number;
  unitsRemaining: number;
  /** The first lesson not yet finished, or null when every one is. */
  nextUnitId: string | null;
};

/**
 * Whether every quiz among these units has a passing attempt. A course with
 * no quizzes passes trivially — "and pass the quizzes" is satisfied by there
 * being none.
 */
export function allQuizzesPassed(
  units: readonly Pick<RollupUnit, "quizId">[],
  passedQuizIds: ReadonlySet<string>,
): boolean {
  return units.every((unit) => unit.quizId === null || passedQuizIds.has(unit.quizId));
}

/** The ids of the quizzes among these units. */
export function quizIdsOf(units: readonly Pick<RollupUnit, "quizId">[]): string[] {
  return units.flatMap((unit) => (unit.quizId === null ? [] : [unit.quizId]));
}

export function rollUpEnrollment(input: RollupInput): Rollup {
  const { units, completedUnitIds } = input;
  const isDone = (unitId: string) => completedUnitIds.has(unitId);

  const completed = units.filter((unit) => isDone(unit.id));
  const remaining = units.filter((unit) => !isDone(unit.id));
  const unitsTotal = units.length;

  const minutesRemaining = remaining.reduce(
    (sum, unit) => sum + unit.estimatedMinutes,
    0,
  );
  const minutesDone = completed.reduce((sum, unit) => sum + unit.estimatedMinutes, 0);

  /*
   * Rounded rather than floored. Flooring makes the last unit of a long
   * course jump from 99% to 100% while every earlier one moves by a visible
   * amount. Rounding keeps the bar honest, and the two special cases below
   * keep it from lying at the ends.
   */
  let progressPercent =
    unitsTotal === 0 ? 0 : Math.round((completed.length / unitsTotal) * 100);

  // Never show 0% once started.
  if (progressPercent === 0 && completed.length > 0) progressPercent = 1;

  const allUnitsDone = unitsTotal > 0 && remaining.length === 0;

  /*
   * Finished stays finished. Somebody who completed the course completed the
   * course that existed then — they hold its certificate, dated that day —
   * and a lesson added afterwards is something new to look at, not a reason
   * to put them back to "in progress". Only a reset (which clears the
   * completion date first) starts them again. DECISIONS 233.
   */
  const finished =
    input.finishedBefore ||
    (allUnitsDone &&
      (input.completionRule === "ALL_UNITS" ||
        allQuizzesPassed(units, input.passedQuizIds)));

  /*
   * 100% is reserved for finished, and only finished. Every unit can be
   * complete while the course is not, because ALL_UNITS_AND_PASS_QUIZZES
   * also wants a passing attempt; a full bar next to "In progress" tells the
   * learner nothing about what is left.
   */
  if (progressPercent >= 100 && !finished) progressPercent = 99;
  if (finished) progressPercent = 100;

  return {
    finished,
    justCompleted: finished && !input.finishedBefore,
    status: statusFor({
      finished,
      started: completed.length > 0 || input.started,
      dueAt: input.dueAt,
      now: input.now,
    }),
    progressPercent,
    minutesRemaining,
    minutesDone,
    unitsTotal,
    unitsCompleted: completed.length,
    unitsRemaining: remaining.length,
    nextUnitId: remaining[0]?.id ?? null,
  };
}

function statusFor(input: {
  finished: boolean;
  started: boolean;
  dueAt: Date | null;
  now: Date;
}): Rollup["status"] {
  if (input.finished) return "COMPLETED";

  /*
   * Overdue beats in-progress and beats not-started. A learner who has not
   * opened a course that was due last week is overdue, not "not started" —
   * the status is the one thing the row needs to say.
   */
  if (input.dueAt !== null && input.dueAt < input.now) return "OVERDUE";

  return input.started ? "IN_PROGRESS" : "NOT_STARTED";
}
