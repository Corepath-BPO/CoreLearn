import { randomUUID } from "node:crypto";

import {
  ASSIGNMENT_INSTRUCTIONS_PLACEHOLDER,
  COURSE_SUMMARY_PLACEHOLDER,
  newPageFor,
  type CompletionCriteria,
  type PageUnitType,
  type UnitContent,
} from "@corelearn/contracts";

/**
 * What a brand-new unit is made of.
 *
 * A lesson is a page, and a new one starts with one block of the kind that
 * was asked for (decision 213). A block has no empty case — a video block
 * cannot exist without a playback URL — so it starts with a recognisable
 * stand-in, which the publish check looks for (`isPlaceholderBlock`). The
 * stand-ins live in the contracts, so the mock and the API cannot disagree
 * about them.
 *
 * The text is written to be obviously unfinished. "Write this lesson." is
 * better than convincing filler, because filler is what gets published by
 * accident.
 */

export const PLACEHOLDER_INSTRUCTIONS = ASSIGNMENT_INSTRUCTIONS_PLACEHOLDER;

export type UnitSeed = {
  estimatedMinutes: number;
  content: UnitContent;
  completionCriteria: CompletionCriteria;
};

/**
 * For the five types that are pages.
 *
 * QUIZ and ASSIGNMENT are not here: each points at a row that has to exist
 * before the unit can reference it, so they are built by the authoring service
 * where there is a transaction to create both in.
 */
export function placeholderFor(type: PageUnitType): UnitSeed {
  return {
    estimatedMinutes: type === "TEXT" ? 3 : 5,
    content: newPageFor(type, randomUUID()),
    completionCriteria:
      // Nothing to measure in somebody else's iframe, so a page that leads
      // with one is ticked by hand.
      type === "EMBED" ? { kind: "MANUAL" } : { kind: "REACHED_END" },
  };
}

export const NEW_QUIZ = {
  title: "New quiz",
  passMark: 80,
  timeLimitSeconds: null,
  attemptsAllowed: null,
  shuffleQuestions: false,
  feedbackMode: "AFTER_SUBMIT",
} as const;

export const NEW_ASSIGNMENT = {
  title: "New assignment",
  instructions: PLACEHOLDER_INSTRUCTIONS,
  dueAt: null,
  allowFiles: true,
  allowText: true,
  acceptedFileTypes: [".pdf", ".docx", ".txt"],
  maxFileSizeBytes: 10 * 1024 * 1024,
} as const;

export const QUIZ_UNIT_MINUTES = 5;
export const SURVEY_UNIT_MINUTES = 3;
export const ASSIGNMENT_UNIT_MINUTES = 15;

/**
 * A new course's summary.
 *
 * It cannot simply be empty: `CourseSchema.summary` is `min(1)`, because a
 * course with no summary is not something the catalogue can render. But a
 * brand-new draft genuinely has not got one, which is what the `NO_SUMMARY`
 * publish issue exists to nag about.
 *
 * A placeholder resolves both — the shape is always valid, and the publish
 * check looks for this exact string rather than for emptiness. Phase 1's mock
 * used the same sentence, so a newly created course reads the way it did when
 * the builder was designed.
 */
export const PLACEHOLDER_SUMMARY = COURSE_SUMMARY_PLACEHOLDER;
