"use client";

import { useState } from "react";
import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import { useSubmitSurvey } from "@corelearn/api-client";
import {
  surveyAnswersProblem,
  toId,
  type SurveyAnswer,
  type SurveyContent,
  type SurveyQuestion,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Checkbox } from "@corelearn/ui/components/checkbox";
import { Textarea } from "@corelearn/ui/components/textarea";
import { cn } from "@corelearn/ui/lib/utils";

/** A radio that looks like a choice card: native underneath, for the keyboard. */
function Choice({
  name,
  checked,
  label,
  onSelect,
  className,
}: {
  name: string;
  checked: boolean;
  label: string;
  onSelect: () => void;
  className?: string;
}) {
  return (
    <label className={cn("relative cursor-pointer", className)}>
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onSelect}
        className="peer sr-only"
      />
      <span
        className={cn(
          "flex min-h-11 items-center justify-center rounded-control border px-3 py-2 text-sm transition-colors duration-150",
          "peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2",
          checked
            ? "border-primary bg-primary-soft text-primary-soft-foreground"
            : "border-border hover:bg-muted",
        )}
      >
        {label}
      </span>
    </label>
  );
}

function QuestionField({
  question,
  answer,
  onAnswer,
}: {
  question: SurveyQuestion;
  answer: SurveyAnswer | undefined;
  onAnswer: (answer: SurveyAnswer | undefined) => void;
}) {
  const name = `survey-${question.id}`;

  switch (question.type) {
    case "RATING":
      return (
        <div>
          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((value) => (
              <Choice
                key={value}
                name={name}
                label={String(value)}
                checked={answer?.type === "RATING" && answer.value === value}
                onSelect={() => {
                  onAnswer({ type: "RATING", questionId: question.id, value });
                }}
              />
            ))}
          </div>
          <div className="flex justify-between pt-1.5 text-xs text-muted-foreground">
            <span>{question.lowLabel}</span>
            <span>{question.highLabel}</span>
          </div>
        </div>
      );
    case "SINGLE":
      return (
        <div className="grid gap-2">
          {question.options.map((option) => (
            <Choice
              key={option.id}
              name={name}
              label={option.text}
              className="[&>span]:justify-start"
              checked={answer?.type === "SINGLE" && answer.optionId === option.id}
              onSelect={() => {
                onAnswer({
                  type: "SINGLE",
                  questionId: question.id,
                  optionId: option.id,
                });
              }}
            />
          ))}
        </div>
      );
    case "MULTIPLE": {
      const chosen = answer?.type === "MULTIPLE" ? answer.optionIds : [];
      return (
        <div className="grid gap-2">
          {question.options.map((option) => (
            <label
              key={option.id}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-control border border-border px-3 py-2 text-sm hover:bg-muted"
            >
              <Checkbox
                checked={chosen.includes(option.id)}
                onCheckedChange={(checked) => {
                  const next =
                    checked === true
                      ? [...chosen, option.id]
                      : chosen.filter((id) => id !== option.id);
                  onAnswer(
                    next.length === 0
                      ? undefined
                      : { type: "MULTIPLE", questionId: question.id, optionIds: next },
                  );
                }}
              />
              {option.text}
            </label>
          ))}
        </div>
      );
    }
    case "TEXT":
      return (
        <Textarea
          id={name}
          aria-labelledby={`${name}-prompt`}
          rows={4}
          value={answer?.type === "TEXT" ? answer.text : ""}
          onChange={(event) => {
            const text = event.target.value;
            onAnswer(
              text.trim() === ""
                ? undefined
                : { type: "TEXT", questionId: question.id, text },
            );
          }}
        />
      );
  }
}

/**
 * A survey, as a learner answers it: every question on one page, Send when
 * the needed ones are answered, and a thank-you once they are in. Says up
 * front whether the answers carry the learner's name. DECISIONS 217.
 */
export function SurveyUnit({
  unitId,
  content,
  unitComplete,
  preview,
  onSubmitted,
}: {
  unitId: string;
  content: SurveyContent;
  unitComplete: boolean;
  /** Somebody who builds the course, looking: nothing is sent. */
  preview: boolean;
  onSubmitted: () => void;
}) {
  const submit = useSubmitSurvey();
  const [answers, setAnswers] = useState<Record<string, SurveyAnswer>>({});

  if (unitComplete) {
    return (
      <div className="mx-auto max-w-reading rounded-card border border-border bg-card p-8 text-center">
        <CheckCircle
          size={40}
          weight="fill"
          aria-hidden
          className="mx-auto text-primary"
        />
        <h2 className="pt-3 font-display text-2xl">Thank you — your answers are in</h2>
        <p className="pt-1 text-sm text-pretty text-muted-foreground">
          {content.anonymous
            ? "They were sent without your name."
            : "The people who run this course can see them."}
        </p>
      </div>
    );
  }

  const given = Object.values(answers);
  const problem = surveyAnswersProblem(content, given);

  return (
    <form
      className="mx-auto max-w-reading space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (problem || preview) return;
        submit.mutate(
          { unitId: toId(unitId), answers: given },
          { onSuccess: onSubmitted },
        );
      }}
    >
      <p className="rounded-control bg-muted px-4 py-3 text-sm text-pretty text-muted-foreground">
        {content.anonymous
          ? "This survey is anonymous: your answers are kept without your name."
          : "Your name is kept with your answers, for the people who run this course."}
      </p>

      <ol className="space-y-6">
        {content.questions.map((question, index) => (
          <li key={question.id} className="space-y-3">
            <p id={`survey-${question.id}-prompt`} className="font-medium text-pretty">
              {String(index + 1)}. {question.prompt}
              {question.required ? null : (
                <span className="pl-2 text-sm font-normal text-muted-foreground">
                  Optional
                </span>
              )}
            </p>
            <QuestionField
              question={question}
              answer={answers[question.id]}
              onAnswer={(answer) => {
                setAnswers((current) => {
                  const next = { ...current };
                  if (answer) next[question.id] = answer;
                  else delete next[question.id];
                  return next;
                });
              }}
            />
          </li>
        ))}
      </ol>

      {submit.error ? (
        <p role="alert" className="text-sm text-destructive">
          {submit.error.message}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={problem !== null || preview || submit.isPending}>
          {submit.isPending ? "Sending…" : "Send answers"}
        </Button>
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {preview
            ? "Answers are not sent from a preview."
            : problem !== null && given.length > 0
              ? problem
              : ""}
        </p>
      </div>
    </form>
  );
}
