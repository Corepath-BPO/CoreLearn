// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { QuizAttemptSchema, type Enrollment } from "@corelearn/contracts";

import { MockConfigStore } from "./config";
import { MockApiClient } from "./mock-client";
import { buildSeed, type MockStore } from "./seed";

/**
 * The mock works out an enrolment the way the API does: from the shared
 * `rollUpEnrollment`, completion rule and all. It used to call a course
 * finished once every lesson was, which for a course that also wants its
 * quizzes passed is a learner the demo congratulates and the real server
 * leaves at 99%. DECISIONS 288.
 *
 * The store is set up directly — every lesson ticked, no passing attempt —
 * because that state is the point, and reaching it through the player would
 * mean watching every video in the seed.
 */

const STORAGE_KEY = "corelearn.mock.store.v1";

function seededWith(store: MockStore) {
  const storage = new Map<string, string>([[STORAGE_KEY, JSON.stringify(store)]]);
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    },
  });
  return new MockApiClient(
    new MockConfigStore({
      persona: "ADMIN",
      latency: "fast",
      failNextRequest: false,
      emptyMode: false,
    }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

/** An enrolment on a course that wants its quizzes passed, every lesson done. */
function everyLessonDoneNoQuizPassed() {
  const store = buildSeed();
  const course = store.courses.find(
    (candidate) =>
      candidate.completionRule === "ALL_UNITS_AND_PASS_QUIZZES" &&
      store.sections.some(
        (section) =>
          section.courseId === candidate.id &&
          section.units.some((unit) => unit.content.type === "QUIZ"),
      ),
  );
  if (!course) throw new Error("The seed has no course that wants its quizzes passed.");
  const units = store.sections
    .filter((section) => section.courseId === course.id)
    .flatMap((section) => section.units);
  const enrollment = store.enrollments.find((e) => e.courseId === course.id);
  if (!enrollment) throw new Error("Nobody is enrolled on that course in the seed.");

  const quizIds = new Set(
    units.flatMap((unit) => (unit.content.type === "QUIZ" ? [unit.content.quizId] : [])),
  );
  const at = new Date("2026-12-01T00:00:00Z").toISOString();
  store.unitProgress = [
    ...store.unitProgress.filter((p) => p.enrollmentId !== enrollment.id),
    ...units.map((unit) => ({
      enrollmentId: enrollment.id,
      unitId: unit.id,
      status: "COMPLETED" as const,
      positionSeconds: 0,
      blockPositions: {},
      blockWatched: {},
      completedAt: at,
    })),
  ];
  store.quizAttempts = store.quizAttempts.filter(
    (attempt) => !(attempt.userId === enrollment.userId && quizIds.has(attempt.quizId)),
  );
  store.enrollments = store.enrollments.map((e) =>
    e.id === enrollment.id
      ? { ...e, status: "IN_PROGRESS", completedAt: null, dueAt: null }
      : e,
  );
  const quiz = store.quizzes.find((candidate) => quizIds.has(candidate.id));
  if (!quiz) throw new Error("That course's quiz is not in the seed.");
  return { store, course, units, enrollment, quiz };
}

/** Any change to the outline recalculates every enrolment on the course. */
async function recalculate(api: MockApiClient, unitId: string, title: string) {
  await api.units.update(unitId, { title });
}

async function enrolmentOf(api: MockApiClient, enrollmentId: string) {
  const rows = await api.enrollments.list({ limit: 500 });
  const row = rows.items.find((item) => item.id === enrollmentId) as
    Partial<Enrollment> | undefined;
  if (!row) throw new Error("The enrolment is not listed.");
  return row;
}

describe("the mock's rollup", () => {
  it("holds a course at 99% with every lesson done until its quiz is passed, as the API does", async () => {
    const { store, units, enrollment } = everyLessonDoneNoQuizPassed();
    const api = seededWith(store);
    const unit = units[0]!;
    await recalculate(api, unit.id, unit.title);

    expect(await enrolmentOf(api, enrollment.id)).toMatchObject({
      status: "IN_PROGRESS",
      progressPercent: 99,
      completedAt: null,
    });
  });

  it("says the quiz holding it is the lesson to open next", async () => {
    const { store, units, enrollment } = everyLessonDoneNoQuizPassed();
    const person = await seededWith(store).users.get(enrollment.userId);
    const row = person.enrollments.find((item) => item.enrollment.id === enrollment.id);
    expect(row?.nextUnitId).toBe(units.find((unit) => unit.content.type === "QUIZ")?.id);
  });

  it("finishes it once the quiz has a passing attempt", async () => {
    const { store, units, enrollment, quiz } = everyLessonDoneNoQuizPassed();
    store.quizAttempts.push(
      QuizAttemptSchema.parse({
        id: "att_passed",
        quizId: quiz.id,
        userId: enrollment.userId,
        attemptNumber: 1,
        answers: [],
        results: [],
        score: 100,
        passed: true,
        awaitingMarking: false,
        startedAt: new Date("2026-12-01T00:00:00Z").toISOString(),
        submittedAt: new Date("2026-12-01T00:05:00Z").toISOString(),
      }),
    );
    const api = seededWith(store);
    const unit = units[0]!;
    await recalculate(api, unit.id, unit.title);

    const row = await enrolmentOf(api, enrollment.id);
    expect(row).toMatchObject({ status: "COMPLETED", progressPercent: 100 });
    expect(row.completedAt).not.toBeNull();
  });
});
