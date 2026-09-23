import {
  QuestionSchema,
  QuizAnswerSchema,
  QuestionResultSchema,
  QuizAttemptSchema,
  QuizSchema,
  type Question,
  type QuestionResult,
  type Quiz,
  type QuizAnswer,
  type QuizAttempt,
} from "@corelearn/contracts";
import { z } from "zod";

import { iso, isoOrNull } from "../common/mappers.js";

/**
 * Quiz rows to quiz contracts.
 *
 * A question is stored as its shared columns plus a jsonb `body` holding
 * whatever its type needs — options and a key for a choice question, accepted
 * answers for a blank. Reassembling it is a spread, and the parse afterwards
 * is what turns "whatever was in that column" back into a discriminated union
 * the rest of the code can switch on exhaustively.
 */

export const QUESTION_SELECT = {
  id: true,
  quizId: true,
  order: true,
  type: true,
  prompt: true,
  explanation: true,
  points: true,
  body: true,
} as const;

export const QUIZ_SELECT = {
  id: true,
  unitId: true,
  title: true,
  passMark: true,
  timeLimitSeconds: true,
  attemptsAllowed: true,
  shuffleQuestions: true,
  feedbackMode: true,
  questions: { orderBy: { order: "asc" }, select: QUESTION_SELECT },
} as const;

type QuestionRow = {
  id: string;
  type: Question["type"];
  prompt: string;
  explanation: string | null;
  points: number;
  body: unknown;
};

export function toQuestion(row: QuestionRow): Question {
  /*
   * The body is spread under the columns rather than over them. A row whose
   * jsonb somehow carried its own `id` or `points` must not be able to
   * override the real ones — the columns are the record.
   */
  const body = (row.body ?? {}) as Record<string, unknown>;

  return QuestionSchema.parse({
    ...body,
    id: row.id,
    type: row.type,
    prompt: row.prompt,
    explanation: row.explanation,
    points: row.points,
  });
}

type QuizRow = {
  id: string;
  unitId: string;
  title: string;
  passMark: number;
  timeLimitSeconds: number | null;
  attemptsAllowed: number | null;
  shuffleQuestions: boolean;
  feedbackMode: Quiz["feedbackMode"];
  questions: QuestionRow[];
};

export function toQuiz(row: QuizRow): Quiz {
  return QuizSchema.parse({
    id: row.id,
    unitId: row.unitId,
    title: row.title,
    passMark: row.passMark,
    timeLimitSeconds: row.timeLimitSeconds,
    attemptsAllowed: row.attemptsAllowed,
    shuffleQuestions: row.shuffleQuestions,
    feedbackMode: row.feedbackMode,
    questions: row.questions.map(toQuestion),
  });
}

export const ATTEMPT_SELECT = {
  id: true,
  quizId: true,
  userId: true,
  attemptNumber: true,
  answers: true,
  results: true,
  score: true,
  passed: true,
  awaitingMarking: true,
  startedAt: true,
  submittedAt: true,
} as const;

type AttemptRow = {
  id: string;
  quizId: string;
  userId: string;
  attemptNumber: number;
  answers: unknown;
  results: unknown;
  score: number;
  passed: boolean;
  awaitingMarking: boolean;
  startedAt: Date;
  submittedAt: Date | null;
};

/**
 * Both arrays are parsed rather than trusted. They are jsonb, so what comes
 * back is `unknown` — and an attempt written by an older shape of the contract
 * should fail here, loudly, rather than halfway through a results screen.
 */
const StoredAnswers = z.array(QuizAnswerSchema);
const StoredResults = z.array(QuestionResultSchema);

export function toQuizAttempt(row: AttemptRow): QuizAttempt {
  return QuizAttemptSchema.parse({
    id: row.id,
    quizId: row.quizId,
    userId: row.userId,
    attemptNumber: row.attemptNumber,
    answers: StoredAnswers.parse(row.answers ?? []),
    results: StoredResults.parse(row.results ?? []),
    score: row.score,
    passed: row.passed,
    awaitingMarking: row.awaitingMarking,
    startedAt: iso(row.startedAt),
    submittedAt: isoOrNull(row.submittedAt),
  });
}

export function storedAnswers(value: unknown): QuizAnswer[] {
  return StoredAnswers.parse(value ?? []);
}

export function storedResults(value: unknown): QuestionResult[] {
  return StoredResults.parse(value ?? []);
}
