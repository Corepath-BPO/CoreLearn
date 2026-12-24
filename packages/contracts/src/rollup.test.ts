import { describe, expect, it } from "vitest";

import {
  allQuizzesPassed,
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
    });

    const passed = rollUpEnrollment(
      input({
        completionRule: "ALL_UNITS_AND_PASS_QUIZZES",
        completedUnitIds: done,
        passedQuizIds: new Set(["quiz-1"]),
      }),
    );
    expect(passed).toMatchObject({ finished: true, progressPercent: 100 });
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
