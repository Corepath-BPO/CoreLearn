"use client";

import {
  CaretLeft,
  CaretRight,
  CheckCircle,
  Info,
  XCircle,
} from "@phosphor-icons/react/dist/ssr";
import type { QuestionResult, QuizAnswer, QuizForLearner } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { PlayerFooterBar } from "@/features/player/player-footer";
import { AnswerInput, isAnswered } from "@/features/quiz/answer-inputs";

type Question = QuizForLearner["questions"][number];

/**
 * Instant feedback for one question.
 *
 * `role="status"` rather than `alert`: a wrong answer in a practice quiz is
 * not an error condition, and an assertive interruption on every question
 * would be exhausting. The icon never carries the verdict alone — the wording
 * does.
 */
function Feedback({ result }: { result: QuestionResult }) {
  const manual = !result.correct && result.explanation === null;

  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-3 rounded-card border p-4",
        manual
          ? "border-border bg-muted"
          : result.correct
            ? "border-primary bg-primary-soft"
            : "border-destructive/40 bg-destructive/5",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "mt-0.5",
          manual
            ? "text-muted-foreground"
            : result.correct
              ? "text-primary-strong"
              : "text-destructive",
        )}
      >
        {manual ? (
          <Info size={20} weight={ICON_WEIGHT} />
        ) : result.correct ? (
          <CheckCircle size={20} weight="fill" />
        ) : (
          <XCircle size={20} weight="fill" />
        )}
      </span>
      <div className="min-w-0 space-y-1">
        <p className="font-medium">
          {manual
            ? "Saved for your trainer to read"
            : result.correct
              ? "That is right"
              : "Not quite"}
        </p>
        {result.explanation !== null ? (
          <p className="max-w-reading text-pretty text-muted-foreground">
            {result.explanation}
          </p>
        ) : manual ? (
          <p className="max-w-reading text-pretty text-muted-foreground">
            Written answers are marked by a person, so this one does not count towards
            your score yet.
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function QuizQuestion({
  question,
  index,
  total,
  answer,
  result,
  onChange,
  onCheck,
  checking,
  checkError,
  onPrevious,
  onNext,
  isLast,
  instantFeedback,
}: {
  question: Question;
  index: number;
  total: number;
  answer: QuizAnswer | undefined;
  result: QuestionResult | undefined;
  onChange: (answer: QuizAnswer) => void;
  onCheck: () => void;
  checking: boolean;
  checkError: Error | null;
  onPrevious: () => void;
  onNext: () => void;
  isLast: boolean;
  instantFeedback: boolean;
}) {
  const answered = isAnswered(question, answer);
  const locked = instantFeedback && result !== undefined;
  // With instant feedback the answer is checked before moving on, so the
  // primary button changes job mid-question rather than sitting next to a
  // second one competing for the same attention.
  const mustCheckFirst = instantFeedback && !locked;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm font-medium text-muted-foreground">
          Question {index + 1} of {total}
          <span className="pl-2 font-normal">
            · {question.points} {question.points === 1 ? "point" : "points"}
          </span>
        </p>
        <h2 className="max-w-reading pt-1 font-display text-xl text-balance">
          {question.prompt}
        </h2>
      </div>

      <AnswerInput
        question={question}
        answer={answer}
        onChange={onChange}
        disabled={locked}
        verdict={result ? (result.correct ? "correct" : "incorrect") : null}
      />

      {result ? <Feedback result={result} /> : null}

      {checkError ? (
        <p role="alert" className="text-sm text-destructive">
          {checkError.message} Your answer is still selected.
        </p>
      ) : null}

      {/* The quiz owns the footer: its buttons, none of the player's (plan P7). */}
      <PlayerFooterBar
        left={
          <Button
            variant="outline"
            size="lg"
            className="px-4"
            aria-label="Previous question"
            onClick={onPrevious}
            disabled={index === 0}
          >
            <CaretLeft weight="bold" />
            Back
          </Button>
        }
        status={
          <>
            <div aria-hidden className="flex gap-1.5">
              {Array.from({ length: total }, (_, dot) => (
                <span
                  key={dot}
                  className={cn(
                    "h-1.5 w-7 rounded-full",
                    dot <= index ? "bg-primary" : "bg-border",
                  )}
                />
              ))}
            </div>
            <p className="text-muted-foreground" aria-live="polite">
              Question {index + 1} of {total}
              {answered ? null : " · not answered yet"}
            </p>
          </>
        }
        right={
          mustCheckFirst ? (
            <Button
              size="lg"
              className="px-5 font-bold"
              onClick={onCheck}
              disabled={!answered || checking}
            >
              {checking ? "Checking…" : "Check answer"}
            </Button>
          ) : (
            <Button size="lg" className="px-5 font-bold" onClick={onNext}>
              {isLast ? "Review answers" : "Next question"}
              <CaretRight weight="bold" />
            </Button>
          )
        }
      />
    </div>
  );
}
