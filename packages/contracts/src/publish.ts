import { ASSIGNMENT_INSTRUCTIONS_PLACEHOLDER, QuestionSchema } from "./assessment";
import { COURSE_SUMMARY_PLACEHOLDER, UnitContentSchema } from "./course";
import { firstUnfinishedBlock, isPlaceholderBlock, questionHasStarterText } from "./page";
import type { PublishIssue } from "./requests";

/**
 * Whether a lesson is fit to be put in front of a learner, and the
 * pre-publish checklist built from the same rules.
 *
 * A draft course cannot be published while any lesson fails them. A published
 * one has no such gate — the builder edits it live — so a lesson that fails
 * them is hidden from learners for as long as it does. DECISIONS 233.
 *
 * Here rather than in the API so that the mock runs the same checklist: it
 * had its own, which blocked a short summary the API allows and let through a
 * quiz question with no right answer, which the API refuses. DECISIONS 288.
 *
 * The rules read a quiz question as the database stores it — the type,
 * prompt, points and explanation in columns of their own and the rest in a
 * `body` — because a question saved half-finished does not parse, and that is
 * exactly the one to report. `questionRowOf` turns a parsed question into a
 * row for callers that hold one.
 */

export type QuestionRow = {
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
  quiz: { questions: readonly QuestionRow[] } | null;
  assignment: { instructions: string } | null;
};

/** A parsed question as the row it is stored as. */
export function questionRowOf(question: {
  id: string;
  type: string;
  prompt: string;
  points: number;
  explanation?: string | null;
}): QuestionRow {
  const { id, type, prompt, points, explanation, ...body } = question;
  return { id, type, prompt, points, explanation: explanation ?? null, body };
}

/** Still holding a block the way it was added, so not finished. */
export function isEmptyUnit(content: unknown): boolean {
  const parsed = UnitContentSchema.safeParse(content);

  // A unit whose content does not parse is broken rather than empty, and the
  // publish check is not the place to say so.
  if (!parsed.success) return false;

  return parsed.data.type === "PAGE" && parsed.data.blocks.some(isPlaceholderBlock);
}

/** The first block still to fill in, for the checklist to open the lesson at. DECISIONS 289. */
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
  return brief.length === 0 || brief === ASSIGNMENT_INSTRUCTIONS_PLACEHOLDER;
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

/** What the checklist reads about a course. */
export type PublishCheckCourse = {
  summary: string;
  coverImageUrl: string | null;
  sections: readonly {
    id: string;
    title: string;
    units: readonly (ReadinessRow & { title: string })[];
  }[];
};

/** An issue before the ids are branded; the caller parses it into the contract. */
export type DraftPublishIssue = {
  code: PublishIssue["code"];
  message: string;
  unitId: string | null;
  sectionId?: string;
  /** The block still to fill in, for a lesson that has one. DECISIONS 289. */
  blockId?: string | null;
  blocking: boolean;
};

/**
 * The pre-publish checklist.
 *
 * Two kinds of issue. A blocking one stops publication — an empty section or
 * a quiz whose question has no right answer is a course that cannot be
 * taken. A non-blocking one is a nag: no cover image is untidy, not broken,
 * and refusing to publish over it would be the tool getting in the way.
 */
export function publishIssues(course: PublishCheckCourse): DraftPublishIssue[] {
  const issues: DraftPublishIssue[] = [];

  /*
   * Empty or still the placeholder. The column cannot actually be empty —
   * the contract requires a character — so in practice this catches a
   * course nobody has written a summary for yet.
   */
  if (
    course.summary.trim().length === 0 ||
    course.summary.trim() === COURSE_SUMMARY_PLACEHOLDER
  ) {
    issues.push({
      code: "NO_SUMMARY",
      message: "Write a summary — it is what people read in the catalogue.",
      unitId: null,
      blocking: true,
    });
  }

  if (course.coverImageUrl === null) {
    issues.push({
      code: "NO_COVER_IMAGE",
      message: "Add a cover image. The catalogue card looks bare without one.",
      unitId: null,
      blocking: false,
    });
  }

  if (course.sections.length === 0) {
    issues.push({
      code: "EMPTY_SECTION",
      message: "This course has no modules yet.",
      unitId: null,
      blocking: true,
    });
  }

  for (const section of course.sections) {
    if (section.units.length === 0) {
      issues.push({
        code: "EMPTY_SECTION",
        message: `"${section.title}" has no lessons in it.`,
        unitId: null,
        sectionId: section.id,
        blocking: true,
      });
    }

    for (const unit of section.units) {
      if (isEmptyUnit(unit.content)) {
        issues.push({
          code: "EMPTY_UNIT",
          message: `"${unit.title}" still has a part that has not been filled in.`,
          unitId: unit.id,
          blockId: unfinishedBlockOf(unit.content),
          blocking: true,
        });
      }

      if (isQuestionlessSurvey(unit.content)) {
        issues.push({
          code: "EMPTY_UNIT",
          message: `"${unit.title}" is a survey with no questions.`,
          unitId: unit.id,
          blocking: true,
        });
      }

      if (isUnwrittenAssignment(unit.assignment)) {
        issues.push({
          code: "EMPTY_UNIT",
          message: `"${unit.title}" needs a brief — what to hand in, and what good looks like.`,
          unitId: unit.id,
          blocking: true,
        });
      }

      if (unit.quiz) {
        for (const question of unit.quiz.questions) {
          if (lacksAnswer(question)) {
            issues.push({
              code: "QUIZ_WITHOUT_CORRECT_ANSWER",
              message: `A question in "${unit.title}" has no right answer set.`,
              unitId: unit.id,
              blocking: true,
            });
          }
          if (hasStarterText(question)) {
            issues.push({
              code: "EMPTY_UNIT",
              message: `A question in "${unit.title}" still has the words it was added with.`,
              unitId: unit.id,
              blocking: true,
            });
          }
        }

        if (unit.quiz.questions.length === 0) {
          issues.push({
            code: "EMPTY_UNIT",
            message: `"${unit.title}" is a quiz with no questions.`,
            unitId: unit.id,
            blocking: true,
          });
        }
      }
    }
  }

  return issues;
}
