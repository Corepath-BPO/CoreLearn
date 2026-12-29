import { describe, expect, it } from "vitest";

import { EnrolledCourseSchema, type EnrolledCourse } from "./enrollment";
import { TodoItemSchema, toDoList, type TodoCandidate } from "./todo";

const now = new Date("2026-12-29T12:00:00.000Z");
const inDays = (days: number) =>
  new Date(now.getTime() + days * 86_400_000).toISOString();

type Overrides = Partial<EnrolledCourse["enrollment"]> & {
  renewBy?: string | null;
  lastOpenedAt?: string | null;
};

/** An untouched course with no date, unless told. */
function candidate(id: string, overrides: Overrides = {}): TodoCandidate {
  const { renewBy = null, lastOpenedAt = null, ...enrollment } = overrides;
  return {
    renewBy,
    lastOpenedAt,
    item: EnrolledCourseSchema.parse({
      enrollment: {
        id,
        tenantId: "ten_1",
        userId: "usr_1",
        courseId: `crs_${id}`,
        source: "MANUAL",
        status: "NOT_STARTED",
        progressPercent: 0,
        minutesRemaining: 20,
        unitsRemaining: 2,
        dueAt: null,
        enrolledAt: inDays(-10),
        completedAt: null,
        lastUnitId: null,
        lastPositionSeconds: 0,
        ...enrollment,
      },
      course: {
        id: `crs_${id}`,
        title: id,
        slug: id,
        summary: "A course.",
        coverImageUrl: null,
        category: "Safety",
        stage: null,
        level: null,
        status: "PUBLISHED",
        visibility: "CATALOG",
        estimatedMinutes: 20,
        unitCount: 2,
        certificateTemplateId: null,
        updatedAt: inDays(-30),
      },
      nextUnitTitle: "First lesson",
      nextUnitId: `unt_${id}`,
    }),
  };
}

const started = { status: "IN_PROGRESS", progressPercent: 50 } as const;
const finished = {
  status: "COMPLETED",
  progressPercent: 100,
  completedAt: inDays(-340),
} as const;

const order = (candidates: TodoCandidate[]) =>
  toDoList(candidates, now).map((row) => row.enrollment.id);

/** One row, on its own. */
const row = (overrides: Overrides) => toDoList([candidate("a", overrides)], now)[0];

describe("the order of the To do list", () => {
  it("is overdue, due soonest, to renew, started, then not started", () => {
    const expected = [
      candidate("overdue-longest", { status: "OVERDUE", dueAt: inDays(-9) }),
      candidate("overdue", { ...started, status: "OVERDUE", dueAt: inDays(-1) }),
      candidate("due-soonest", { dueAt: inDays(2) }),
      candidate("due-later", { ...started, dueAt: inDays(40) }),
      candidate("renew-soonest", { ...finished, renewBy: inDays(3) }),
      candidate("renew-later", { ...finished, renewBy: inDays(21) }),
      candidate("opened-today", { ...started, lastOpenedAt: inDays(0) }),
      candidate("opened-last-week", { ...started, lastOpenedAt: inDays(-7) }),
      candidate("assigned-today", { enrolledAt: inDays(0) }),
      candidate("assigned-last-week", { enrolledAt: inDays(-7) }),
    ];
    const ids = expected.map(({ item }) => item.enrollment.id);

    expect(order(expected)).toEqual(ids);
    expect(order([...expected].reverse())).toEqual(ids);
  });

  it("goes by the date when the stored status has not caught up", () => {
    // Due an hour ago; the daily job has not marked it overdue yet.
    expect(
      order([
        candidate("due", { dueAt: inDays(1) }),
        candidate("just-late", { ...started, dueAt: inDays(-1 / 24) }),
        candidate("very-late", { status: "OVERDUE", dueAt: inDays(-5) }),
      ]),
    ).toEqual(["very-late", "just-late", "due"]);
  });

  it("puts the most recently opened first when the dates are the same", () => {
    expect(
      order([
        candidate("untouched", { dueAt: inDays(5) }),
        candidate("older", { ...started, dueAt: inDays(5), lastOpenedAt: inDays(-3) }),
        candidate("newer", { ...started, dueAt: inDays(5), lastOpenedAt: inDays(-1) }),
      ]),
    ).toEqual(["newer", "older", "untouched"]);
  });

  it("is the same whatever order the rows were read in", () => {
    const rows = [candidate("b"), candidate("a"), candidate("c")];
    expect(order(rows)).toEqual(["a", "b", "c"]);
    expect(order([...rows].reverse())).toEqual(["a", "b", "c"]);
  });

  it("does not change the list it is given", () => {
    const rows = [candidate("b"), candidate("a")];
    toDoList(rows, now);
    expect(rows.map(({ item }) => item.enrollment.id)).toEqual(["b", "a"]);
  });
});

describe("what is on it", () => {
  it("leaves out a finished course with nothing to renew", () => {
    expect(order([candidate("done", finished)])).toEqual([]);
    expect(order([candidate("done-late", { ...finished, dueAt: inDays(-3) })])).toEqual(
      [],
    );
  });

  it("orders a finished course by its certificate, not by its old due date", () => {
    expect(
      order([
        candidate("renew", { ...finished, dueAt: inDays(-300), renewBy: inDays(1) }),
        candidate("due", { dueAt: inDays(9) }),
      ]),
    ).toEqual(["due", "renew"]);
  });

  it("orders a course reset for renewal by the certificate when it has no date", () => {
    expect(
      order([
        candidate("started", { ...started, lastOpenedAt: inDays(0) }),
        candidate("reset", { renewBy: inDays(8) }),
      ]),
    ).toEqual(["reset", "started"]);
  });

  it("is empty for somebody with nothing", () => {
    expect(toDoList([], now)).toEqual([]);
  });
});

describe("what a row says to do", () => {
  it("starts a course nobody has opened, overdue or not", () => {
    expect(row({})?.nextAction).toBe("START");
    expect(row({ status: "OVERDUE", dueAt: inDays(-1) })?.nextAction).toBe("START");
  });

  it("resumes one that has been opened, even with no lesson finished", () => {
    expect(row(started)?.nextAction).toBe("RESUME");
    expect(
      row({ status: "OVERDUE", dueAt: inDays(-1), lastOpenedAt: inDays(-2) })?.nextAction,
    ).toBe("RESUME");
  });

  it("renews a finished one, and starts again one that was reset for it", () => {
    expect(row({ ...finished, renewBy: inDays(8) })?.nextAction).toBe("RENEW");
    expect(row({ renewBy: inDays(8) })).toMatchObject({
      nextAction: "START",
      renewBy: inDays(8),
    });
  });

  it("carries its kind, the lesson it goes to and the course", () => {
    const item = row({});
    expect(item).toMatchObject({ kind: "COURSE", nextUnitId: "unt_a", renewBy: null });
    expect(TodoItemSchema.parse(item)).toEqual(item);
  });
});
