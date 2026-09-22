"use client";

import {
  ArrowClockwise,
  CheckCircle,
  ClockCountdown,
  Hourglass,
  ListChecks,
  Target,
  XCircle,
} from "@phosphor-icons/react/dist/ssr";
import type { QuizAttempt, QuizForLearner } from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatRelativeDay } from "@corelearn/ui/lib/format";

import { formatCountdown } from "@/features/quiz/use-quiz-timer";

function Fact({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 text-muted-foreground" aria-hidden>
        {icon}
      </span>
      <div>
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="font-medium">{value}</p>
      </div>
    </div>
  );
}

/**
 * What you are walking into, before you start.
 *
 * Everything that changes how someone would approach the quiz — the pass mark,
 * the clock, how many tries are left — is on this screen, because after the
 * first question it is too late to act on any of it.
 */
export function QuizIntro({
  quiz,
  attempts,
  attemptsLeft,
  onStart,
  onReview,
  starting,
  error,
}: {
  quiz: QuizForLearner;
  attempts: readonly QuizAttempt[];
  attemptsLeft: number | null;
  onStart: () => void;
  /** Opens a finished attempt's results, which is where a trainer's marks are. */
  onReview: (attempt: QuizAttempt) => void;
  starting: boolean;
  error: Error | null;
}) {
  const best = attempts.reduce<QuizAttempt | null>(
    (highest, attempt) =>
      highest === null || attempt.score > highest.score ? attempt : highest,
    null,
  );
  const hasPassed = attempts.some((attempt) => attempt.passed);
  const outOfAttempts = attemptsLeft !== null && attemptsLeft <= 0;

  return (
    <div className="max-w-2xl space-y-6">
      <div className="rounded-card border border-border bg-card p-6">
        {/* The player already shows the quiz title as the page heading, so
            repeating it here would be the same words twice in a row. */}
        {hasPassed ? (
          <Badge variant="secondary" className="mb-3">
            <CheckCircle weight="fill" aria-hidden />
            Passed
          </Badge>
        ) : null}
        <p className="pb-6 text-muted-foreground">
          {quiz.feedbackMode === "INSTANT"
            ? "You will see whether each answer is right as you go."
            : "Answers are marked once you submit, so you can change your mind up to the end."}
        </p>

        <div className="grid gap-5 sm:grid-cols-2">
          <Fact
            icon={<ListChecks size={20} weight={ICON_WEIGHT} />}
            label="Questions"
            value={`${String(quiz.questionCount)} · ${String(quiz.totalPoints)} points`}
          />
          <Fact
            icon={<Target size={20} weight={ICON_WEIGHT} />}
            label="Pass mark"
            value={`${String(quiz.passMark)}%`}
          />
          <Fact
            icon={<ClockCountdown size={20} weight={ICON_WEIGHT} />}
            label="Time limit"
            value={
              quiz.timeLimitSeconds === null
                ? "No limit — take your time"
                : `${formatCountdown(quiz.timeLimitSeconds)} from when you start`
            }
          />
          <Fact
            icon={<ArrowClockwise size={20} weight={ICON_WEIGHT} />}
            label="Attempts"
            value={
              attemptsLeft === null
                ? "As many as you need"
                : attemptsLeft === 1
                  ? "1 left"
                  : `${String(attemptsLeft)} left`
            }
          />
        </div>

        {error ? (
          <p role="alert" className="pt-5 text-sm text-destructive">
            {error.message}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-3 pt-6">
          <Button onClick={onStart} disabled={starting || outOfAttempts} size="lg">
            {starting
              ? "Starting…"
              : attempts.length === 0
                ? "Start the quiz"
                : hasPassed
                  ? "Take it again"
                  : "Try again"}
          </Button>
          {outOfAttempts ? (
            <p className="text-sm text-muted-foreground">
              You have used every attempt. Ask your trainer to reset it.
            </p>
          ) : quiz.timeLimitSeconds !== null ? (
            <p className="text-sm text-muted-foreground">
              The clock starts as soon as you begin.
            </p>
          ) : null}
        </div>
      </div>

      {attempts.length > 0 ? (
        <section aria-labelledby="attempt-history">
          <h3 id="attempt-history" className="pb-1 font-medium">
            Your attempts
          </h3>
          <p className="pb-3 text-sm text-muted-foreground">
            Open one to see how each question went.
          </p>
          <ul className="space-y-2">
            {[...attempts]
              .sort((a, b) => b.attemptNumber - a.attemptNumber)
              .map((attempt) => (
                <li key={attempt.id}>
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 rounded-card border border-border bg-card px-4 py-3 text-left transition-colors duration-150 hover:border-input"
                    onClick={() => {
                      onReview(attempt);
                    }}
                  >
                    <span
                      className={
                        attempt.passed ? "text-primary-strong" : "text-muted-foreground"
                      }
                      aria-hidden
                    >
                      {attempt.passed ? (
                        <CheckCircle size={20} weight="fill" />
                      ) : attempt.awaitingMarking ? (
                        <Hourglass size={20} weight={ICON_WEIGHT} />
                      ) : (
                        <XCircle size={20} weight={ICON_WEIGHT} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">
                        Attempt {attempt.attemptNumber} · {attempt.score}%
                        {attempt.id === best?.id && attempts.length > 1 ? (
                          <span className="pl-2 text-sm font-normal text-muted-foreground">
                            best
                          </span>
                        ) : null}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {attempt.submittedAt === null
                          ? "Not finished"
                          : formatRelativeDay(new Date(attempt.submittedAt))}
                        {attempt.awaitingMarking
                          ? " · a written answer is still with your trainer"
                          : ""}
                      </p>
                    </div>
                    {/* Undecided is not a fail, and calling it one would be a
                        verdict nobody has reached yet. */}
                    <span className="text-sm font-medium">
                      {attempt.passed
                        ? "Passed"
                        : attempt.awaitingMarking
                          ? "Being marked"
                          : "Not passed"}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
