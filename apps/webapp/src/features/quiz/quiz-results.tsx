"use client";

import {
  ArrowCounterClockwise,
  CaretRight,
  CheckCircle,
  Info,
  Trophy,
  XCircle,
} from "@phosphor-icons/react/dist/ssr";
import type { QuizAttempt, QuizForLearner } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Celebration } from "@corelearn/ui/components/celebration";
import { ProgressRing } from "@corelearn/ui/components/progress-ring";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { PlayerFooterBar } from "@/features/player/player-footer";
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
  courseFinished = false,
  celebrate = true,
}: {
  quiz: QuizForLearner;
  attempt: QuizAttempt;
  attemptsLeft: number | null;
  onRetryAll: () => void;
  onRetryMissed: () => void;
  onContinue: () => void;
  continueLabel: string;
  passedUnit: boolean;
  /** Passing finished the course; the line and the button must agree on it. */
  courseFinished?: boolean;
  /**
   * Off when an old attempt is being looked back at. Confetti for something
   * that happened last week is a party nobody asked for, and the announcement
   * would tell a screen reader user they had just passed something they
   * passed days ago.
   */
  celebrate?: boolean;
}) {
  const byId = new Map(quiz.questions.map((question) => [question.id, question]));
  const resultFor = new Map(attempt.results.map((result) => [result.questionId, result]));
  const answerFor = new Map(attempt.answers.map((answer) => [answer.questionId, answer]));

  /*
   * Waiting is a property of the answer, not of the question.
   *
   * A written question left blank has nothing for anyone to read, so it is
   * marked like any other miss; one that was answered and has since been read
   * carries a mark and a comment. Asking the result rather than the question
   * type is what tells those three apart.
   */
  const awaitingMarking = attempt.results.filter((result) => result.needsMarking).length;
  const missed = attempt.results.filter(
    (result) => !result.correct && !result.needsMarking,
  );
  /*
   * Points, not a count of questions.
   *
   * Once a person can give part marks for a written answer, "you got 3 of 3
   * right" is a sentence that can sit above a question scored 6 out of 10.
   * Points are what the percentage is made of, so they are what it is
   * explained with.
   */
  const marked = quiz.questions.filter(
    (question) => resultFor.get(question.id)?.needsMarking !== true,
  );
  const markedPoints = marked.reduce((sum, question) => sum + question.points, 0);
  const earnedPoints = attempt.results
    .filter((result) => !result.needsMarking)
    .reduce((sum, result) => sum + result.pointsAwarded, 0);
  const outOfAttempts = attemptsLeft !== null && attemptsLeft <= 0;
  // Failed, with a go left: trying again is the next step.
  const retrying = !attempt.passed && !outOfAttempts;

  return (
    <div className="max-w-2xl space-y-6">
      <Reveal
        passed={attempt.passed && celebrate}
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
              {attempt.passed
                ? "You passed"
                : awaitingMarking > 0
                  ? "Waiting on your trainer"
                  : "Not this time"}
            </h2>
            <p className="pt-1 text-pretty">
              You scored <strong>{attempt.score}%</strong> and needed {quiz.passMark}%.
              That is {earnedPoints} of {markedPoints} points on the{" "}
              {marked.length === 1 ? "question" : "questions"} marked so far.
            </p>
            {awaitingMarking > 0 ? (
              <p className="pt-2 text-sm text-pretty text-muted-foreground">
                {awaitingMarking === 1
                  ? "One written answer is with your trainer and is not counted above. "
                  : `${String(awaitingMarking)} written answers are with your trainer and are not counted above. `}
                {attempt.passed
                  ? "You have already done enough to pass, whatever they give it."
                  : "Whether you passed depends on what they give it."}
              </p>
            ) : null}
          </div>
        </div>
      </Reveal>

      {attempt.passed && passedUnit ? (
        <p className="flex items-center gap-2 text-sm font-medium text-primary-strong">
          <Trophy size={18} weight="fill" aria-hidden />
          {courseFinished
            ? "You have finished the course."
            : "This lesson is now marked complete."}
        </p>
      ) : null}

      <section aria-labelledby="results-detail" className="space-y-2">
        <h3 id="results-detail" className="pb-1 font-medium">
          Every question
        </h3>

        {quiz.questions.map((question, index) => {
          const result = resultFor.get(question.id);
          const given = describeAnswer(question, answerFor.get(question.id));
          const waiting = result?.needsMarking ?? false;
          const correct = result?.correct ?? false;
          const points = byId.get(question.id)?.points ?? 0;

          return (
            <div
              key={question.id}
              className="flex items-start gap-3 rounded-card border border-border bg-card px-4 py-3"
            >
              <span
                aria-hidden
                className={cn(
                  "mt-0.5 shrink-0",
                  waiting
                    ? "text-muted-foreground"
                    : correct
                      ? "text-primary-strong"
                      : "text-destructive",
                )}
              >
                {waiting ? (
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
                      waiting
                        ? "text-muted-foreground"
                        : correct
                          ? "text-primary-strong"
                          : "text-destructive",
                    )}
                  >
                    {waiting ? "With your trainer" : correct ? "Correct" : "Incorrect"}
                  </span>
                  {result?.markerComment !== null && result?.markerComment !== undefined
                    ? ` · ${String(result.pointsAwarded)} of ${String(points)}`
                    : ""}
                </p>
                <p className="font-medium text-pretty">{question.prompt}</p>
                <p className="text-sm text-muted-foreground">
                  <span className="text-foreground">Your answer: </span>
                  {given ?? "You skipped this one."}
                </p>
                {result?.markerComment !== null && result?.markerComment !== undefined ? (
                  <p className="max-w-reading pt-1 text-sm text-pretty">
                    <span className="text-muted-foreground">From your trainer: </span>
                    {result.markerComment}
                  </p>
                ) : null}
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

      {/* A second go at the whole quiz, when Retry is only the ones missed. */}
      {retrying && missed.length > 0 && missed.length < quiz.questions.length ? (
        <Button variant="link" className="self-start px-0" onClick={onRetryAll}>
          <ArrowCounterClockwise weight={ICON_WEIGHT} aria-hidden />
          Take the whole quiz again
        </Button>
      ) : null}

      {/*
        The quiz owns the footer. Failed with a go left, Retry is the main
        button and moving on is the quiet one; otherwise moving on is (plan P7).
      */}
      <PlayerFooterBar
        left={
          retrying ? (
            <Button variant="outline" size="lg" className="px-4" onClick={onContinue}>
              {continueLabel}
            </Button>
          ) : (
            <span className="hidden sm:block" />
          )
        }
        status={
          attempt.passed ? (
            <p className="flex items-center gap-2 font-semibold text-primary-strong">
              <CheckCircle size={16} weight="fill" aria-hidden className="shrink-0" />
              Quiz passed · {attempt.score}%
            </p>
          ) : outOfAttempts ? (
            <p className="text-pretty text-muted-foreground">
              That was your last attempt. Ask your trainer if you need another.
            </p>
          ) : (
            <p className="text-muted-foreground">
              {attemptsLeft === null
                ? "Not passed yet"
                : attemptsLeft === 1
                  ? "Not passed yet · 1 attempt left"
                  : `Not passed yet · ${String(attemptsLeft)} attempts left`}
            </p>
          )
        }
        right={
          retrying ? (
            <Button
              size="lg"
              className="px-5 font-bold"
              onClick={missed.length > 0 ? onRetryMissed : onRetryAll}
            >
              <ArrowCounterClockwise weight="bold" aria-hidden />
              {/* Short on a phone, so both buttons share one row with Retry beside, not under. */}
              <span className="sm:hidden">Retry</span>
              <span className="hidden sm:inline">
                {missed.length > 0 && missed.length < quiz.questions.length
                  ? `Retry the ${missed.length === 1 ? "one" : String(missed.length)} I missed`
                  : "Retry the quiz"}
              </span>
            </Button>
          ) : (
            <Button size="lg" className="px-5 font-bold" onClick={onContinue}>
              {continueLabel}
              <CaretRight weight="bold" />
            </Button>
          )
        }
      />
    </div>
  );
}
