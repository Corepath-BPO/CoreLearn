"use client";

import { useEffect, useRef } from "react";
import { CaretLeft, PencilSimple, Warning } from "@phosphor-icons/react/dist/ssr";
import type { QuizAnswer, QuizForLearner } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { PlayerFooterBar } from "@/features/player/player-footer";
import { isAnswered } from "@/features/quiz/answer-inputs";
import { describeAnswer } from "@/features/quiz/describe-answer";

/**
 * The last look before submitting.
 *
 * Unanswered questions are called out by name rather than counted, because
 * "2 unanswered" tells you there is a problem and not where it is. Submitting
 * with gaps is still allowed — running out of patience is a legitimate way to
 * finish a quiz, and blocking it would strand anyone on a question they cannot
 * answer.
 */
export function QuizReview({
  quiz,
  answers,
  onJumpTo,
  onBack,
  onSubmit,
  submitting,
  error,
}: {
  quiz: QuizForLearner;
  answers: ReadonlyMap<string, QuizAnswer>;
  onJumpTo: (index: number) => void;
  onBack: () => void;
  onSubmit: () => void;
  submitting: boolean;
  error: Error | null;
}) {
  const missing = quiz.questions.filter(
    (question) => !isAnswered(question, answers.get(question.id)),
  );

  /*
   * Review answers, the button that opens this, goes away as it does, and
   * focus fell to the page. It moves to the heading instead, so a screen
   * reader says where the learner is and Tab goes on from there.
   */
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 ref={headingRef} tabIndex={-1} className="font-display text-xl outline-none">
          Check your answers
        </h2>
        <p className="pt-1 text-muted-foreground">
          {missing.length === 0
            ? "Every question is answered. You can still change any of them."
            : missing.length === 1
              ? "One question is still blank."
              : `${String(missing.length)} questions are still blank.`}
        </p>
      </div>

      <ol className="space-y-2">
        {quiz.questions.map((question, index) => {
          const answer = answers.get(question.id);
          const given = describeAnswer(question, answer);
          const blank = !isAnswered(question, answer);

          return (
            <li key={question.id}>
              <button
                type="button"
                onClick={() => {
                  onJumpTo(index);
                }}
                className={cn(
                  "group flex w-full items-start gap-3 rounded-card border px-4 py-3 text-left transition-colors duration-150",
                  blank
                    ? "border-warning-foreground/30 bg-warning-soft"
                    : "border-border bg-card hover:border-input",
                )}
              >
                <span className="pt-0.5 font-mono text-sm text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-pretty">{question.prompt}</span>
                  <span
                    className={cn(
                      "block truncate pt-0.5 text-sm",
                      blank
                        ? "font-medium text-warning-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {blank ? (
                      <>
                        <Warning
                          size={14}
                          weight={ICON_WEIGHT}
                          aria-hidden
                          className="mr-1 inline align-[-2px]"
                        />
                        Not answered
                      </>
                    ) : (
                      (given ?? "Answered")
                    )}
                  </span>
                </span>
                <PencilSimple
                  size={16}
                  weight={ICON_WEIGHT}
                  aria-hidden
                  className="mt-1 shrink-0 text-muted-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                />
                <span className="sr-only">Edit this answer</span>
              </button>
            </li>
          );
        })}
      </ol>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error.message}
        </p>
      ) : null}

      <PlayerFooterBar
        left={
          <Button
            variant="outline"
            size="lg"
            className="px-4"
            aria-label="Back to the questions"
            onClick={onBack}
          >
            <CaretLeft weight="bold" />
            Back
          </Button>
        }
        status={
          <p className="text-muted-foreground">
            {missing.length === 0
              ? "Every question answered"
              : `${String(missing.length)} not answered`}
          </p>
        }
        right={
          <Button
            size="lg"
            className="px-5 font-bold"
            onClick={onSubmit}
            disabled={submitting}
          >
            {submitting ? "Submitting…" : "Submit the quiz"}
          </Button>
        }
      />
    </div>
  );
}
