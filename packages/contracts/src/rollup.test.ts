import { describe, expect, it } from "vitest";

import {
  allQuizzesPassed,
  countedUnits,
  quizIdsOf,
  rollUpEnrollment,
  type RollupInput,
} from "./rollup";

const now = new Date("2026-12-24T00:00:00Z");

/** Two lessons and a quiz, ten minutes each. */
const units = [
  { id: "a", estimatedMinutes: 10, quizId: null },
  { id: "b", estimatedMinutes: 10, quizId: null },
  { id: "q", estimatedMinutes: 10, quizId: "quiz-1" },
];

function input(overrides: Partial<RollupInput> = {}): RollupInput {
  return {
    units,
    completedUnitIds: new Set(),
    passedQuizIds: new Set(),
    completionRule: "ALL_UNITS",
    finishedBefore: false,
    started: false,
    dueAt: null,
    now,
    ...overrides,
  };
}

describe("rollUpEnrollment", () => {
  it("is not started, at 0%, with everything left, before anything is done", () => {
    expect(rollUpEnrollment(input())).toMatchObject({
      finished: false,
      justCompleted: false,
      status: "NOT_STARTED",
      progressPercent: 0,
      minutesRemaining: 30,
      minutesDone: 0,
      unitsTotal: 3,
      unitsCompleted: 0,
      unitsRemaining: 3,
      nextUnitId: "a",
    });
  });

  it("is in progress once a lesson is opened, though none is finished", () => {
    expect(rollUpEnrollment(input({ started: true })).status).toBe("IN_PROGRESS");
  });

  it("rounds, and never shows 0% once something is finished", () => {
    const many = Array.from({ length: 300 }, (_, index) => ({
      id: String(index),
      estimatedMinutes: 1,
      quizId: null,
    }));
    const rollup = rollUpEnrollment(
      input({ units: many, completedUnitIds: new Set(["0"]) }),
    );
    expect(rollup.progressPercent).toBe(1);
    expect(
      rollUpEnrollment(input({ completedUnitIds: new Set(["a"]) })).progressPercent,
    ).toBe(33);
  });

  it("finishes a course on every lesson when that is its rule", () => {
    const rollup = rollUpEnrollment(
      input({ completedUnitIds: new Set(["a", "b", "q"]) }),
    );
    expect(rollup).toMatchObject({
      finished: true,
      justCompleted: true,
      status: "COMPLETED",
      progressPercent: 100,
      unitsRemaining: 0,
      nextUnitId: null,
    });
  });

  it("holds an every-lesson-and-pass-quizzes course at 99% until the quiz is passed", () => {
    const done = new Set(["a", "b", "q"]);
    const unpassed = rollUpEnrollment(
      input({
        completionRule: "ALL_UNITS_AND_PASS_QUIZZES",
        completedUnitIds: done,
        started: true,
      }),
    );
    expect(unpassed).toMatchObject({
      finished: false,
      status: "IN_PROGRESS",
      progressPercent: 99,
      unitsRemaining: 0,
      // Every lesson is done, so Continue goes to the quiz holding it.
      nextUnitId: "q",
    });

    const passed = rollUpEnrollment(
      input({
        completionRule: "ALL_UNITS_AND_PASS_QUIZZES",
        completedUnitIds: done,
        passedQuizIds: new Set(["quiz-1"]),
      }),
    );
    expect(passed).toMatchObject({
      finished: true,
      progressPercent: 100,
      nextUnitId: null,
    });
  });

  it("keeps a finished course finished when a lesson is added", () => {
    const rollup = rollUpEnrollment(
      input({ completedUnitIds: new Set(["a"]), finishedBefore: true }),
    );
    expect(rollup).toMatchObject({
      finished: true,
      justCompleted: false,
      status: "COMPLETED",
      progressPercent: 100,
      unitsRemaining: 2,
    });
  });

  it("is overdue past its due date, whether started or not, until finished", () => {
    const dueAt = new Date("2026-12-01T00:00:00Z");
    expect(rollUpEnrollment(input({ dueAt })).status).toBe("OVERDUE");
    expect(rollUpEnrollment(input({ dueAt, started: true })).status).toBe("OVERDUE");
    expect(
      rollUpEnrollment(input({ dueAt, completedUnitIds: new Set(["a", "b", "q"]) }))
        .status,
    ).toBe("COMPLETED");
  });

  it("never finishes a course with no lessons", () => {
    expect(rollUpEnrollment(input({ units: [] }))).toMatchObject({
      finished: false,
      progressPercent: 0,
    });
  });
});

describe("allQuizzesPassed", () => {
  it("is true for a course with no quizzes, and only once every quiz is passed", () => {
    expect(allQuizzesPassed([{ quizId: null }], new Set())).toBe(true);
    expect(allQuizzesPassed(units, new Set())).toBe(false);
    expect(allQuizzesPassed(units, new Set(["quiz-1"]))).toBe(true);
    expect(quizIdsOf(units)).toEqual(["quiz-1"]);
  });
});

describe("the chosen lessons rule", () => {
  /** "b" is extra reading; "a" and the quiz are what the course asks for. */
  const chosen = [
    { id: "a", estimatedMinutes: 10, quizId: null, countsTowardCompletion: true },
    { id: "b", estimatedMinutes: 10, quizId: null, countsTowardCompletion: false },
    { id: "q", estimatedMinutes: 10, quizId: "quiz-1", countsTowardCompletion: true },
  ];

  it("finishes once every chosen lesson is done, whatever else is not", () => {
    const rollup = rollUpEnrollment(
      input({
        units: chosen,
        completionRule: "CHOSEN_UNITS",
        completedUnitIds: new Set(["a", "q"]),
      }),
    );
    expect(rollup).toMatchObject({
      finished: true,
      justCompleted: true,
      status: "COMPLETED",
      progressPercent: 100,
      unitsTotal: 2,
      unitsRemaining: 0,
      minutesRemaining: 0,
      // The extra lesson is still where Continue goes.
      nextUnitId: "b",
    });
  });

  it("measures the bar and what is left against the chosen lessons only", () => {
    const rollup = rollUpEnrollment(
      input({
        units: chosen,
        completionRule: "CHOSEN_UNITS",
        completedUnitIds: new Set(["a", "b"]),
      }),
    );
    expect(rollup).toMatchObject({
      finished: false,
      progressPercent: 50,
      unitsTotal: 2,
      unitsCompleted: 1,
      unitsRemaining: 1,
      minutesRemaining: 10,
      // Time spent on the extra lesson still counts toward the weekly goal.
      minutesDone: 20,
      nextUnitId: "q",
    });
  });

  it("is ignored by the other rules", () => {
    const rollup = rollUpEnrollment(
      input({ units: chosen, completedUnitIds: new Set(["a", "q"]) }),
    );
    expect(rollup.finished).toBe(false);
    expect(rollup.unitsTotal).toBe(3);
  });

  it("asks for every lesson when none is chosen, rather than none", () => {
    const none = chosen.map((unit) => ({ ...unit, countsTowardCompletion: false }));
    expect(countedUnits(none, "CHOSEN_UNITS")).toHaveLength(3);
    expect(
      rollUpEnrollment(input({ units: none, completionRule: "CHOSEN_UNITS" })).finished,
    ).toBe(false);
  });

  it("counts a lesson that does not say, as every lesson counts until unticked", () => {
    expect(countedUnits(units, "CHOSEN_UNITS")).toHaveLength(3);
  });
});
