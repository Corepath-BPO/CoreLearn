"use client";

import { useMemo, useState } from "react";
import {
  ArrowCounterClockwise,
  CheckCircle,
  XCircle,
} from "@phosphor-icons/react/dist/ssr";
import type { QuestionBlock, QuizAnswer } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { isRightAnswer, learnerCopy } from "@/features/player/practice";
import { effectiveAnswer } from "@/features/quiz/describe-answer";
import { AnswerInput, isAnswered } from "@/features/quiz/answer-inputs";

/**
 * A practice question on a lesson page.
 *
 * Answered, checked and explained on the spot, and recorded nowhere: it does
 * not count towards anything and does not hold up finishing the page
 * (decision 213). So it can be tried again as often as somebody likes — which
 * is most of what practice is for.
 *
 * The inputs are the quiz's own, so a question looks and behaves the same
 * here as it does in a quiz.
 */
export function PracticeQuestion({ block }: { block: QuestionBlock }) {
  const question = useMemo(() => learnerCopy(block.question), [block.question]);
  const [answer, setAnswer] = useState<QuizAnswer | undefined>(undefined);
  const [checked, setChecked] = useState<boolean | null>(null);

  const given = effectiveAnswer(question, answer);

  return (
    <section
      aria-label="Practice question"
      className="space-y-4 rounded-card border border-border bg-card p-5 sm:p-6"
    >
      <p className="text-xs font-medium text-muted-foreground">Check yourself</p>

      {block.image ? (
        // eslint-disable-next-line @next/next/no-img-element -- an uploaded file, served by the API rather than next/image
        <img
          src={block.image.url}
          alt={block.image.alt}
          className="max-h-80 rounded-card border border-border object-contain"
        />
      ) : null}

      <p className="font-medium text-pretty">{question.prompt}</p>

      <AnswerInput
        question={question}
        answer={answer}
        disabled={checked !== null}
        verdict={checked === null ? null : checked ? "correct" : "incorrect"}
        onChange={(next) => {
          setAnswer(next);
        }}
      />

      {checked === null ? (
        <Button
          variant="secondary"
          disabled={!isAnswered(question, answer)}
          onClick={() => {
            if (given) setChecked(isRightAnswer(block.question, given));
          }}
        >
          Check my answer
        </Button>
      ) : (
        <div className="space-y-3">
          <div
            role="status"
            className={cn(
              "flex items-start gap-3 rounded-card border p-4",
              checked
                ? "border-primary bg-primary-soft"
                : "border-destructive/40 bg-destructive/5",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "mt-0.5",
                checked ? "text-primary-strong" : "text-destructive",
              )}
            >
              {checked ? (
                <CheckCircle size={20} weight="fill" />
              ) : (
                <XCircle size={20} weight="fill" />
              )}
            </span>
            <div className="min-w-0 space-y-1">
              <p className="font-medium">{checked ? "That is right" : "Not quite"}</p>
              {block.question.explanation ? (
                <p className="max-w-reading text-pretty text-muted-foreground">
                  {block.question.explanation}
                </p>
              ) : null}
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="-ml-3"
            onClick={() => {
              setAnswer(undefined);
              setChecked(null);
            }}
          >
            <ArrowCounterClockwise weight={ICON_WEIGHT} aria-hidden />
            Try again
          </Button>
        </div>
      )}
    </section>
  );
}
