"use client";

import { CheckCircle, Info, Trophy, XCircle } from "@phosphor-icons/react/dist/ssr";
import type { QuizAttempt, QuizForLearner } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Celebration } from "@corelearn/ui/components/celebration";
import { ProgressRing } from "@corelearn/ui/components/progress-ring";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { describeAnswer } from "@/features/quiz/describe-answer";

/**
 * Confetti when it is earned, and nothing in the way when it is not.
 *
 * Celebration deliberately keeps its children at opacity 0 until it fires, so
 * wrapping the score panel in it unconditionally made the whole panel
 * invisible to anyone who had just failed — which is exactly the person who
 * most needs to read it.
 */
function Reveal({
  passed,
  announcement,
  children,
}: {
  passed: boolean;
  announcement: string;
  children: React.ReactNode;
}) {
  if (!passed) return children;
  return (
    <Celebration active announcement={announcement}>
      {children}
    </Celebration>
  );
}

/**
 * How it went, question by question.
 *
 * The score is stated in words before the ring renders it, so the outcome does
 * not depend on reading a shape or a colour. Every question is listed whether
 * right or wrong — a results screen that only shows mistakes tells you what to
 * fix but not what you actually know.
 */
export function QuizResults({
  quiz,
  attempt,
  attemptsLeft,
  onRetryAll,
  onRetryMissed,
  onContinue,
  continueLabel,
  passedUnit,
}: {
  quiz: QuizForLearner;
  attempt: QuizAttempt;
  attemptsLeft: number | null;
  onRetryAll: () => void;
  onRetryMissed: () => void;
  onContinue: () => void;
  continueLabel: string;
  passedUnit: boolean;
}) {
  const byId = new Map(quiz.questions.map((question) => [question.id, question]));
  const resultFor = new Map(attempt.results.map((result) => [result.questionId, result]));
  const answerFor = new Map(attempt.answers.map((answer) => [answer.questionId, answer]));

  const awaitingMarking = quiz.questions.filter(
    (question) => question.type === "FREE_TEXT",
  ).length;
  const missed = attempt.results.filter((result) => {
    const question = byId.get(result.questionId);
    return !result.correct && question?.type !== "FREE_TEXT";
  });
  const gradedCount = quiz.questions.length - awaitingMarking;
  const correctCount = attempt.results.filter((result) => result.correct).length;
  const outOfAttempts = attemptsLeft !== null && attemptsLeft <= 0;

  return (
    <div className="max-w-2xl space-y-6">
      <Reveal
        passed={attempt.passed}
        announcement={`You passed ${quiz.title} with ${String(attempt.score)} percent.`}
      >
        <div
          className={cn(
            "flex flex-col items-center gap-5 rounded-hero border p-8 text-center sm:flex-row sm:text-left",
            attempt.passed ? "border-primary bg-primary-soft" : "border-border bg-card",
          )}
        >
          <ProgressRing
            value={attempt.score}
            size={112}
            label={`Score: ${String(attempt.score)} percent`}
            tone={attempt.passed ? "primary" : "reward"}
          >
            <span className="font-display text-2xl tabular-nums">{attempt.score}%</span>
          </ProgressRing>
          <div className="min-w-0">
            <h2 className="font-display text-2xl text-balance">
              {attempt.passed ? "You passed" : "Not this time"}
            </h2>
            <p className="pt-1 text-pretty">
              You scored <strong>{attempt.score}%</strong> and needed {quiz.passMark}%.
              You got {correctCount} of {gradedCount} marked questions right.
            </p>
            {awaitingMarking > 0 ? (
              <p className="pt-2 text-sm text-muted-foreground">
                {awaitingMarking === 1
                  ? "One written answer is with your trainer and is not counted above."
                  : `${String(awaitingMarking)} written answers are with your trainer and are not counted above.`}
              </p>
            ) : null}
          </div>
        </div>
      </Reveal>

      {attempt.passed && passedUnit ? (
        <p className="flex items-center gap-2 text-sm font-medium text-primary-strong">
          <Trophy size={18} weight="fill" aria-hidden />
          This lesson is now marked complete.
        </p>
      ) : null}

      <section aria-labelledby="results-detail" className="space-y-2">
        <h3 id="results-detail" className="pb-1 font-medium">
          Every question
        </h3>

        {quiz.questions.map((question, index) => {
          const result = resultFor.get(question.id);
          const given = describeAnswer(question, answerFor.get(question.id));
          const manual = question.type === "FREE_TEXT";
          const correct = result?.correct ?? false;

          return (
            <div
              key={question.id}
              className="flex items-start gap-3 rounded-card border border-border bg-card px-4 py-3"
            >
              <span
                aria-hidden
                className={cn(
                  "mt-0.5 shrink-0",
                  manual
                    ? "text-muted-foreground"
                    : correct
                      ? "text-primary-strong"
                      : "text-destructive",
                )}
              >
                {manual ? (
                  <Info size={20} weight={ICON_WEIGHT} />
                ) : correct ? (
                  <CheckCircle size={20} weight="fill" />
                ) : (
                  <XCircle size={20} weight="fill" />
                )}
              </span>

              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm text-muted-foreground">
                  Question {index + 1} ·{" "}
                  <span
                    className={cn(
                      "font-medium",
                      manual
                        ? "text-muted-foreground"
                        : correct
                          ? "text-primary-strong"
                          : "text-destructive",
                    )}
                  >
                    {manual ? "With your trainer" : correct ? "Correct" : "Incorrect"}
                  </span>
                </p>
                <p className="font-medium text-pretty">{question.prompt}</p>
                <p className="text-sm text-muted-foreground">
                  <span className="text-foreground">Your answer: </span>
                  {given ?? "You skipped this one."}
                </p>
                {result?.explanation !== null && result?.explanation !== undefined ? (
                  <p className="max-w-reading pt-1 text-sm text-pretty text-muted-foreground">
                    {result.explanation}
                  </p>
                ) : null}
              </div>
            </div>
          );
        })}
      </section>

      <div className="flex flex-wrap items-center gap-3 border-t border-border pt-5">
        <Button size="lg" onClick={onContinue}>
          {continueLabel}
        </Button>

        {!outOfAttempts ? (
          <>
            {missed.length > 0 ? (
              <Button variant="outline" onClick={onRetryMissed}>
                Retry the {missed.length === 1 ? "one" : String(missed.length)} I missed
              </Button>
            ) : null}
            <Button variant="ghost" onClick={onRetryAll}>
              Take the whole quiz again
            </Button>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">
            That was your last attempt. Ask your trainer if you need another.
          </p>
        )}
      </div>

      {!outOfAttempts && attemptsLeft !== null ? (
        <p className="text-sm text-muted-foreground">
          {attemptsLeft === 1
            ? "One attempt left after this one."
            : `${String(attemptsLeft)} attempts left after this one.`}
        </p>
      ) : null}
    </div>
  );
}
