import { type Prisma } from "@corelearn/database";
import {
  QuestionSchema,
  UnitContentSchema,
  firstUnfinishedBlock,
  isPlaceholderBlock,
  questionHasStarterText,
} from "@corelearn/contracts";

import { PLACEHOLDER_INSTRUCTIONS } from "../authoring/placeholders.js";

/**
 * Whether a lesson is fit to be put in front of a learner.
 *
 * These are the publish check's per-lesson rules (`AuthoringService
 * .publishCheck`), kept here so that the check and the learner's view of a
 * course cannot disagree. A draft course cannot be published while any lesson
 * fails them. A published one has no such gate — the builder edits it live —
 * so a lesson an author has just added, or half-rebuilt, fails them for as long
 * as it is unfinished, and while it does it is hidden from learners: not in
 * their outline, not playable, not one of the lessons they have left.
 * DECISIONS 233.
 */

/** What the rules read. */
export const READINESS_SELECT = {
  id: true,
  content: true,
  quiz: {
    select: {
      questions: {
        select: {
          id: true,
          type: true,
          body: true,
          prompt: true,
          points: true,
          explanation: true,
        },
      },
    },
  },
  assignment: { select: { instructions: true } },
} as const;

type QuestionRow = {
  id: string;
  type: string;
  prompt: string;
  points: number;
  explanation: string | null;
  body: unknown;
};

export type ReadinessRow = {
  id: string;
  content: unknown;
  quiz: { questions: QuestionRow[] } | null;
  assignment: { instructions: string } | null;
};

/** Still holding a block the way it was added, so not finished. */
export function isEmptyUnit(content: unknown): boolean {
  const parsed = UnitContentSchema.safeParse(content);

  // A unit whose content does not parse is broken rather than empty, and the
  // publish check is not the place to say so.
  if (!parsed.success) return false;

  return parsed.data.type === "PAGE" && parsed.data.blocks.some(isPlaceholderBlock);
}

/** The first block still to fill in, for the checklist to open the lesson at. */
export function unfinishedBlockOf(content: unknown): string | null {
  const parsed = UnitContentSchema.safeParse(content);
  if (!parsed.success || parsed.data.type !== "PAGE") return null;
  return firstUnfinishedBlock(parsed.data);
}

export function isQuestionlessSurvey(content: unknown): boolean {
  const parsed = UnitContentSchema.safeParse(content);
  return (
    parsed.success && parsed.data.type === "SURVEY" && parsed.data.questions.length === 0
  );
}

/** An assignment whose brief nobody has written: blank, or still the stand-in. */
export function isUnwrittenAssignment(
  assignment: { instructions: string } | null,
): boolean {
  if (assignment === null) return false;
  const brief = assignment.instructions.trim();
  return brief.length === 0 || brief === PLACEHOLDER_INSTRUCTIONS;
}

export function lacksAnswer(row: QuestionRow): boolean {
  const parsed = QuestionSchema.safeParse({
    ...((row.body ?? {}) as Record<string, unknown>),
    id: row.id,
    type: row.type,
    prompt: row.prompt,
    points: row.points,
    explanation: row.explanation,
  });

  /*
   * A question that will not parse has no usable answer key by definition —
   * it is missing the field that makes it one — so it is reported rather than
   * skipped. This is the check that catches a half-finished question saved
   * from the builder.
   */
  if (!parsed.success) return true;

  switch (parsed.data.type) {
    case "SINGLE":
      return parsed.data.correctOptionId.length === 0;
    case "MULTIPLE":
      return parsed.data.correctOptionIds.length === 0;
    case "FILL_BLANK":
      return parsed.data.acceptedAnswers.length === 0;
    // True/false always has one, ordering and matching are their own answer,
    // and free text is marked by a person.
    default:
      return false;
  }
}

/**
 * A quiz question still holding the prompt or options the quiz editor added it
 * with ("New question", "First option"). DECISIONS 238.
 */
export function hasStarterText(row: QuestionRow): boolean {
  const body = (row.body ?? {}) as {
    options?: unknown;
    items?: unknown;
  };
  const texts = (value: unknown) =>
    Array.isArray(value)
      ? value.filter(
          (entry): entry is { text: string } =>
            typeof (entry as { text?: unknown }).text === "string",
        )
      : undefined;
  return questionHasStarterText({
    prompt: row.prompt,
    options: texts(body.options),
    items: texts(body.items),
  });
}

/** Any of the rules failing. */
export function isUnready(unit: ReadinessRow): boolean {
  return (
    isEmptyUnit(unit.content) ||
    isQuestionlessSurvey(unit.content) ||
    isUnwrittenAssignment(unit.assignment) ||
    (unit.quiz !== null &&
      (unit.quiz.questions.length === 0 ||
        unit.quiz.questions.some(lacksAnswer) ||
        unit.quiz.questions.some(hasStarterText)))
  );
}

/**
 * The lessons of these courses that learners do not see yet.
 *
 * One query for any number of courses, because Home and My learning ask for a
 * page of enrolments at once.
 */
export async function unreadyUnitIds(
  tx: Prisma.TransactionClient,
  courseIds: readonly string[],
): Promise<Set<string>> {
  if (courseIds.length === 0) return new Set();

  const units = await tx.unit.findMany({
    where: { section: { courseId: { in: [...courseIds] } } },
    select: READINESS_SELECT,
  });

  return new Set(units.filter(isUnready).map((unit) => unit.id));
}
