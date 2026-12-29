"use client";

import { useCallback, useMemo, useState } from "react";
import { ClockCountdown } from "@phosphor-icons/react/dist/ssr";
import {
  useCheckAnswer,
  useCheckedAnswers,
  useQuiz,
  useQuizAttempts,
  useStartQuizAttempt,
  useSubmitQuizAttempt,
} from "@corelearn/api-client";
import type { QuestionResult, QuizAnswer, QuizAttempt } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ErrorIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { effectiveAnswer } from "@/features/quiz/describe-answer";
import { QuizIntro } from "@/features/quiz/quiz-intro";
import { QuizQuestion } from "@/features/quiz/quiz-question";
import { QuizResults } from "@/features/quiz/quiz-results";
import { QuizReview } from "@/features/quiz/quiz-review";
import { formatCountdown, useQuizTimer } from "@/features/quiz/use-quiz-timer";

type Phase = "intro" | "question" | "review" | "results";

/** Under two minutes the countdown turns urgent; it is also announced. */
const URGENT_SECONDS = 120;

const EMPTY_ANSWERS: ReadonlyMap<string, QuizAnswer> = new Map();

function QuizSkeleton() {
  return (
    <div className="max-w-2xl space-y-4" aria-busy>
      <Skeleton className="h-7 w-1/2" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-40 w-full rounded-card" />
      <Skeleton className="h-11 w-40" />
    </div>
  );
}

/**
 * A quiz, from the intro through to the results.
 *
 * The attempt lives on the server from the moment it starts, so a timed quiz
 * cannot be reset by reloading the page — an unfinished attempt is resumed,
 * clock included, rather than replaced. Which phase to show is derived from
 * whether such an attempt exists, so there is no effect racing the query to
 * put the learner back where they were.
 *
 * Answers are held locally until submit, apart from the ones a quiz with
 * instant feedback has checked: those are kept on the attempt and stand. A
 * reopened attempt shows them again, with their verdicts, and opens at the
 * first question still to answer (DECISIONS 327). Answers not yet checked are
 * still lost on a reload.
 */
export function QuizUnit({
  quizId,
  unitComplete,
  onPassed,
  onContinue,
  hasNext,
  courseFinished = false,
}: {
  quizId: string;
  unitComplete: boolean;
  onPassed: () => void;
  onContinue: () => void;
  hasNext: boolean;
  /** Passing this finished the course, so the results and their button say so. */
  courseFinished?: boolean;
}) {
  const quiz = useQuiz(quizId);
  const attemptsQuery = useQuizAttempts(quizId);
  const startAttempt = useStartQuizAttempt(quizId);
  const checkAnswer = useCheckAnswer(quizId);
  const submitAttempt = useSubmitQuizAttempt(quizId);

  // `null` means "wherever the attempt says", which is how a resumed attempt
  // lands on its questions without an effect.
  const [phase, setPhase] = useState<Phase | null>(null);
  const [startedAttempt, setStartedAttempt] = useState<QuizAttempt | null>(null);
  const [cursor, setCursor] = useState(0);
  const [sequence, setSequence] = useState<readonly number[] | null>(null);
  const [answers, setAnswers] = useState(EMPTY_ANSWERS);
  const [results, setResults] = useState<ReadonlyMap<string, QuestionResult>>(new Map());
  const [finished, setFinished] = useState<QuizAttempt | null>(null);
  const [reviewing, setReviewing] = useState<QuizAttempt | null>(null);
  // The attempt whose stored answers are already in `answers`.
  const [seededFor, setSeededFor] = useState<string | null>(null);

  const allAttempts = useMemo(() => attemptsQuery.data ?? [], [attemptsQuery.data]);
  const submitted = useMemo(
    () => allAttempts.filter((attempt) => attempt.submittedAt !== null),
    [allAttempts],
  );
  const openAttempt = allAttempts.find((attempt) => attempt.submittedAt === null) ?? null;
  const active = startedAttempt ?? openAttempt;
  // An attempt opened before this page was: a reload, or a quiz left and
  // come back to.
  const resumed = startedAttempt === null ? openAttempt : null;
  /*
   * The attempts as they are now, not a copy cached before this page opened.
   * A quiz left inside the app and come back to would otherwise open from
   * attempts fetched before its last answers were checked, show those
   * questions blank, and never fill them in (COR-132).
   */
  const attemptsFresh = attemptsQuery.isFetchedAfterMount;
  const instant = quiz.data?.feedbackMode === "INSTANT";
  const shown: Phase = phase ?? (active ? "question" : "intro");

  const questions = useMemo(() => quiz.data?.questions ?? [], [quiz.data]);
  const order = useMemo(
    () => sequence ?? questions.map((_, index) => index),
    [questions, sequence],
  );
  const question = questions[order[cursor] ?? 0];

  /*
   * A reopened attempt brings back the answers it has checked. The server
   * keeps the first answer checked for each question and marks that one on
   * submit, so a page that showed the question blank would let the learner
   * pick again, be told the verdict on the old answer, and be scored on
   * answers they could not see. Set while rendering, once per attempt, as
   * React allows for state that follows a prop, so it cannot race the query.
   */
  if (resumed && attemptsFresh && quiz.data && seededFor !== resumed.id) {
    const stored = new Map(resumed.answers.map((answer) => [answer.questionId, answer]));
    const firstOpen = questions.findIndex((item) => !stored.has(item.id));
    setSeededFor(resumed.id);
    setAnswers(stored);
    setResults(new Map());
    setSequence(null);
    setCursor(firstOpen >= 0 ? firstOpen : Math.max(0, questions.length - 1));
  }

  const checkedBefore = useMemo(
    () => (instant && resumed ? resumed.answers : []),
    [instant, resumed],
  );
  const verdicts = useCheckedAnswers(quizId, resumed?.id ?? null, checkedBefore, instant);
  const shownResults = useMemo(() => {
    const merged = new Map<string, QuestionResult>();
    for (const result of verdicts.data ?? []) merged.set(result.questionId, result);
    for (const [id, result] of results) merged.set(id, result);
    return merged;
  }, [results, verdicts.data]);

  const attemptsAllowed = quiz.data?.attemptsAllowed ?? null;
  const attemptsLeft =
    attemptsAllowed === null ? null : Math.max(0, attemptsAllowed - submitted.length);

  const { mutate: submit, isPending: submitting, error: submitError } = submitAttempt;

  const doSubmit = useCallback(() => {
    if (!active) return;
    const payload = questions
      .map((item) => effectiveAnswer(item, answers.get(item.id)))
      .filter((answer): answer is QuizAnswer => answer !== undefined);

    submit(
      { attemptId: active.id, answers: payload },
      {
        onSuccess: (attempt) => {
          setFinished(attempt);
          setStartedAttempt(null);
          setPhase("results");
          if (attempt.passed && !unitComplete) onPassed();
        },
      },
    );
  }, [active, answers, onPassed, questions, submit, unitComplete]);

  // Time runs out on the attempt, not on the person: whatever has been
  // answered so far is submitted rather than thrown away.
  const secondsLeft = useQuizTimer({
    startedAt: active?.startedAt ?? null,
    limitSeconds: quiz.data?.timeLimitSeconds ?? null,
    running: shown === "question" || shown === "review",
    onExpire: doSubmit,
  });

  const begin = useCallback(
    (carried: ReadonlyMap<string, QuizAnswer>, only: number[] | null) => {
      startAttempt.mutate(undefined, {
        onSuccess: (attempt) => {
          setStartedAttempt(attempt);
          setSeededFor(attempt.id);
          setAnswers(carried);
          setResults(new Map());
          setSequence(only);
          setCursor(0);
          setFinished(null);
          setPhase("question");
        },
      });
    },
    [startAttempt],
  );

  if (quiz.isPending || attemptsQuery.isPending) return <QuizSkeleton />;
  // Until the fresh attempts are in, unless this page started its own.
  if (!attemptsFresh && startedAttempt === null) return <QuizSkeleton />;

  if (quiz.error || !quiz.data) {
    return (
      <EmptyState
        illustration={<ErrorIllustration />}
        title="This quiz could not load"
        body={quiz.error?.message ?? "The quiz is missing."}
        action={<Button onClick={() => void quiz.refetch()}>Try again</Button>}
      />
    );
  }

  const data = quiz.data;

  /*
   * The results screen, for the attempt just finished or an older one.
   *
   * Looking back at an attempt matters more now that a trainer's marks and
   * comments land on it after the fact — without this, feedback on a written
   * answer would only ever exist on a screen the learner had already left.
   */
  const showing = finished ?? reviewing;
  if (showing !== null && (reviewing !== null || shown === "results")) {
    const live = finished !== null;
    return (
      <QuizResults
        quiz={data}
        attempt={showing}
        attemptsLeft={attemptsLeft}
        celebrate={live}
        passedUnit={live && showing.passed}
        courseFinished={live && showing.passed && courseFinished}
        continueLabel={
          live
            ? courseFinished && showing.passed
              ? "Back to the course"
              : hasNext
                ? "Continue to the next lesson"
                : "Back to the course"
            : "Back to the quiz"
        }
        onContinue={() => {
          if (live) onContinue();
          else setReviewing(null);
        }}
        onRetryAll={() => {
          setReviewing(null);
          begin(EMPTY_ANSWERS, null);
        }}
        onRetryMissed={() => {
          setReviewing(null);
          const missedIds = new Set(
            showing.results
              .filter((result) => !result.correct)
              .map((result) => result.questionId),
          );
          // The answers that were right are carried into the new attempt, so
          // the learner re-answers only what they missed but still submits a
          // complete set. Free text is never auto-marked correct, so it comes
          // along to be written again.
          const carried = new Map(
            showing.answers
              .filter((answer) => !missedIds.has(answer.questionId))
              .map((answer) => [answer.questionId, answer] as const),
          );
          const only = data.questions
            .map((item, index) => (missedIds.has(item.id) ? index : -1))
            .filter((index) => index >= 0);
          // Missing every question makes this an ordinary retake, and saying
          // "your correct answers have been carried over" when there were
          // none would be a small lie on a screen that has just told someone
          // they failed.
          const partial = only.length < data.questions.length;
          begin(partial ? carried : EMPTY_ANSWERS, partial ? only : null);
        }}
      />
    );
  }

  /*
   * Submitting a reopened attempt: the refetch after it finds no open attempt
   * a moment before the results arrive. The review stays up until they do,
   * rather than flashing the start screen.
   */
  if (shown === "intro" || (!active && !submitting)) {
    return (
      <QuizIntro
        quiz={data}
        attempts={submitted}
        attemptsLeft={attemptsLeft}
        starting={startAttempt.isPending}
        error={startAttempt.error}
        onStart={() => {
          begin(EMPTY_ANSWERS, null);
        }}
        onReview={(attempt) => {
          setReviewing(attempt);
        }}
      />
    );
  }

  const answeredCount = order.filter((index) => {
    const item = data.questions[index];
    return item ? answers.has(item.id) : false;
  }).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <div className="min-w-48 flex-1">
          <ProgressBar
            size="sm"
            value={Math.round((answeredCount / Math.max(1, order.length)) * 100)}
            label={`${data.title} progress`}
          />
        </div>

        {secondsLeft !== null ? (
          <p
            className={cn(
              "flex items-center gap-2 text-sm font-medium tabular-nums",
              secondsLeft <= URGENT_SECONDS
                ? "text-destructive"
                : "text-muted-foreground",
            )}
          >
            <ClockCountdown size={18} weight={ICON_WEIGHT} aria-hidden />
            <span className="sr-only">Time remaining: </span>
            <time>{formatCountdown(secondsLeft)}</time>
          </p>
        ) : null}
      </div>

      {/* Announced once, so the countdown itself can stay silent. */}
      <p aria-live="assertive" className="sr-only">
        {secondsLeft === URGENT_SECONDS ? "Two minutes remaining." : ""}
      </p>

      {sequence !== null ? (
        <p className="rounded-card border border-border bg-muted px-4 py-3 text-sm">
          You are re-answering the {sequence.length === 1 ? "question" : "questions"} you
          missed. Your correct answers have been carried over.
        </p>
      ) : null}

      {shown === "review" ? (
        <QuizReview
          quiz={data}
          answers={answers}
          submitting={submitting}
          error={submitError}
          onJumpTo={(index) => {
            const position = order.indexOf(index);
            setCursor(position >= 0 ? position : 0);
            setPhase("question");
          }}
          onBack={() => {
            setCursor(Math.max(0, order.length - 1));
            setPhase("question");
          }}
          onSubmit={doSubmit}
        />
      ) : question ? (
        <QuizQuestion
          question={question}
          index={cursor}
          total={order.length}
          answer={answers.get(question.id)}
          result={shownResults.get(question.id)}
          checkedEarlier={checkedBefore.some(
            (answer) => answer.questionId === question.id,
          )}
          verdictUnavailable={verdicts.isError}
          checking={checkAnswer.isPending}
          checkError={checkAnswer.error}
          instantFeedback={data.feedbackMode === "INSTANT"}
          isLast={cursor + 1 >= order.length}
          onChange={(answer) => {
            setAnswers((current) => new Map(current).set(answer.questionId, answer));
          }}
          onCheck={() => {
            const answer = answers.get(question.id);
            if (!answer || !active) return;
            checkAnswer.mutate(
              { attemptId: active.id, answer },
              {
                onSuccess: (result) => {
                  setResults((current) =>
                    new Map(current).set(result.questionId, result),
                  );
                },
              },
            );
          }}
          onNext={() => {
            if (cursor + 1 >= order.length) setPhase("review");
            else setCursor((index) => index + 1);
          }}
          onPrevious={() => {
            setCursor((index) => Math.max(0, index - 1));
          }}
        />
      ) : null}
    </div>
  );
}
