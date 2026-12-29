import { type z } from "zod";

import type { CourseSummary } from "./course";
import {
  LearnerKindSchema,
  NextActionSchema,
  type LearnerKind,
  type NextAction,
} from "./enums";
import { EnrolledCourseSchema, type EnrolledCourse } from "./enrollment";
import { IsoDateTimeSchema } from "./primitives";

/**
 * The learner's To do list: what to do next, most urgent first.
 *
 * The API and the mock each read their own rows and hand them to `toDoList`,
 * so the demo and the server cannot order the same list differently.
 * DECISIONS 318.
 */

export const TodoItemSchema = EnrolledCourseSchema.extend({
  kind: LearnerKindSchema,
  /** What its button says. It goes to `nextUnitId`, or to the course when that is null. */
  nextAction: NextActionSchema,
  /**
   * When the certificate this course gave runs out, once that is inside the
   * organisation's reminder window. Null when there is nothing to renew.
   */
  renewBy: IsoDateTimeSchema.nullable(),
});
export type TodoItem = z.infer<typeof TodoItemSchema>;

export type TodoCandidate = {
  item: EnrolledCourse;
  /** See `TodoItem.renewBy`. */
  renewBy: string | null;
  /** When the learner was last in the course. Null if they have not opened it. */
  lastOpenedAt: string | null;
};

/**
 * What a course is to the learner: the one place that decides it. Everything
 * is a course until there are lessons to sign or to attend, which will be
 * worked out here.
 */
export function learnerKindOf(_course: CourseSummary): LearnerKind {
  return "COURSE";
}

/** In the order they are listed. */
const GROUPS = ["OVERDUE", "DUE", "RENEW", "STARTED", "NOT_STARTED"] as const;
type Group = (typeof GROUPS)[number];

/**
 * Overdue, then due soonest, then certificates to renew, then courses with no
 * date: the started ones, then the rest. Within a group the earliest date is
 * first, then the most recently opened, then the most recently assigned.
 *
 * A finished course is on the list only while it has a certificate to renew.
 */
export function toDoList(candidates: readonly TodoCandidate[], now: Date): TodoItem[] {
  return candidates
    .filter(({ item, renewBy }) => !isFinished(item) || renewBy !== null)
    .map((candidate) => ({ candidate, ...placeOf(candidate, now) }))
    .sort(
      (a, b) =>
        GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) ||
        a.date - b.date ||
        openedAt(b.candidate) - openedAt(a.candidate) ||
        Date.parse(b.candidate.item.enrollment.enrolledAt) -
          Date.parse(a.candidate.item.enrollment.enrolledAt) ||
        // Never left to the order the rows were read in.
        a.candidate.item.enrollment.id.localeCompare(b.candidate.item.enrollment.id),
    )
    .map(({ candidate }) => ({
      ...candidate.item,
      kind: learnerKindOf(candidate.item.course),
      nextAction: nextActionOf(candidate),
      renewBy: candidate.renewBy,
    }));
}

/**
 * Its group, and the date it is ordered by there (0 where there is none).
 *
 * Read from the due date, not the OVERDUE status: that is stored, and only
 * catches up when the daily job runs or the learner does something.
 */
function placeOf(candidate: TodoCandidate, now: Date): { group: Group; date: number } {
  const { item, renewBy } = candidate;

  if (!isFinished(item) && item.enrollment.dueAt !== null) {
    const date = Date.parse(item.enrollment.dueAt);
    return { group: date < now.getTime() ? "OVERDUE" : "DUE", date };
  }
  if (renewBy !== null) return { group: "RENEW", date: Date.parse(renewBy) };
  return { group: isStarted(candidate) ? "STARTED" : "NOT_STARTED", date: 0 };
}

function nextActionOf(candidate: TodoCandidate): NextAction {
  if (isFinished(candidate.item)) return "RENEW";
  return isStarted(candidate) ? "RESUME" : "START";
}

function isFinished(item: EnrolledCourse): boolean {
  return item.enrollment.status === "COMPLETED";
}

/** Not from the status alone, because OVERDUE does not say whether it was started. */
function isStarted({ item, lastOpenedAt }: TodoCandidate): boolean {
  return (
    lastOpenedAt !== null ||
    item.enrollment.status === "IN_PROGRESS" ||
    item.enrollment.progressPercent > 0
  );
}

function openedAt({ lastOpenedAt }: TodoCandidate): number {
  return lastOpenedAt === null ? 0 : Date.parse(lastOpenedAt);
}
