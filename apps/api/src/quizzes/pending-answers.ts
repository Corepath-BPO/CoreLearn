import { type Prisma } from "@corelearn/database";
import { PendingAnswerSchema, type PendingAnswer } from "@corelearn/contracts";

import { taughtBy } from "../auth/teaching.js";
import { iso } from "../common/mappers.js";
import { storedAnswers, storedResults, toQuestion } from "./quiz.mappers.js";

/**
 * Written answers nobody has read yet.
 *
 * In its own module because two screens have to agree about it: the grading
 * queue lists these, and the dashboard counts them. They used to be worked out
 * separately — the queue one row per answer, the dashboard one per attempt —
 * so a quiz with two written questions was one thing on the dashboard and two
 * in the queue it linked to. Both now call this, so they cannot disagree.
 */

export const PENDING_ATTEMPT_WHERE = {
  awaitingMarking: true,
  submittedAt: { not: null },
} satisfies Prisma.QuizAttemptWhereInput;

/** As PENDING_ATTEMPT_WHERE, on the courses an instructor teaches. DECISIONS 216. */
export function pendingAttemptsFor(
  teacherId: string | null,
): Prisma.QuizAttemptWhereInput {
  return teacherId === null
    ? PENDING_ATTEMPT_WHERE
    : {
        ...PENDING_ATTEMPT_WHERE,
        quiz: { unit: { section: { course: taughtBy(teacherId) } } },
      };
}

export const PENDING_ATTEMPT_SELECT = {
  id: true,
  userId: true,
  answers: true,
  results: true,
  submittedAt: true,
  quiz: {
    select: {
      title: true,
      questions: {
        select: {
          id: true,
          prompt: true,
          points: true,
          body: true,
          type: true,
          explanation: true,
        },
      },
      unit: {
        select: { section: { select: { course: { select: { title: true } } } } },
      },
    },
  },
} satisfies Prisma.QuizAttemptSelect;

type PendingAttemptRow = Prisma.QuizAttemptGetPayload<{
  select: typeof PENDING_ATTEMPT_SELECT;
}>;

/**
 * One entry per answer rather than per attempt, because a marker works through
 * answers and an attempt with two written questions is two decisions.
 *
 * Expanded in memory rather than in SQL. The rows are attempts and the queue
 * is answers, and the answers live inside a jsonb array — so there is no join
 * that produces the right shape. The set is small by construction: it is only
 * what is waiting to be marked.
 */
export function pendingAnswers(attempts: readonly PendingAttemptRow[]): PendingAnswer[] {
  const pending: PendingAnswer[] = [];

  for (const attempt of attempts) {
    const answers = storedAnswers(attempt.answers);
    const results = storedResults(attempt.results);

    for (const result of results) {
      if (!result.needsMarking) continue;

      const question = attempt.quiz.questions.find(
        (candidate) => candidate.id === result.questionId,
      );
      if (!question) continue;

      const parsed = toQuestion(question);
      if (parsed.type !== "FREE_TEXT") continue;

      const answer = answers.find(
        (candidate) => candidate.questionId === result.questionId,
      );
      if (answer?.type !== "FREE_TEXT") continue;

      pending.push(
        PendingAnswerSchema.parse({
          attemptId: attempt.id,
          questionId: result.questionId,
          userId: attempt.userId,
          quizTitle: attempt.quiz.title,
          courseTitle: attempt.quiz.unit.section.course.title,
          prompt: parsed.prompt,
          sampleAnswer: parsed.sampleAnswer,
          answerText: answer.text,
          pointsAvailable: parsed.points,
          submittedAt: iso(attempt.submittedAt!),
        }),
      );
    }
  }

  return pending;
}
