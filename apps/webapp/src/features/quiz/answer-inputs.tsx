"use client";

import { useId } from "react";
import { toId, type QuizAnswer, type QuizForLearner } from "@corelearn/contracts";

import { Checkbox } from "@corelearn/ui/components/checkbox";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { SortableList } from "@corelearn/ui/components/sortable-list";
import { Textarea } from "@corelearn/ui/components/textarea";

import { effectiveAnswer } from "@/features/quiz/describe-answer";
import { cn } from "@corelearn/ui/lib/utils";

type Question = QuizForLearner["questions"][number];

export type AnswerInputProps = {
  question: Question;
  answer: QuizAnswer | undefined;
  onChange: (answer: QuizAnswer) => void;
  /** Locked once the answer has been graded, in instant-feedback quizzes. */
  disabled?: boolean;
  /** Set once graded, so a wrong choice stops looking like a right one. */
  verdict?: "correct" | "incorrect" | null;
};

/**
 * One input per question type.
 *
 * Single and multiple choice are real radio and checkbox inputs rather than
 * styled buttons: they come with keyboard behaviour and group semantics that
 * would otherwise have to be rebuilt, badly.
 */

function ChoiceRow({
  children,
  selected,
  disabled,
  verdict,
}: {
  children: React.ReactNode;
  selected: boolean;
  disabled?: boolean;
  verdict?: "correct" | "incorrect" | null;
}) {
  // Green is this app's word for "right", so a graded-wrong choice must not
  // keep wearing it — it would contradict the feedback directly below.
  const wrong = selected && verdict === "incorrect";

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-card border px-4 py-3 transition-colors duration-150",
        wrong
          ? "border-destructive bg-destructive/5"
          : selected
            ? "border-primary bg-primary-soft"
            : "border-border bg-card",
        !disabled && !selected && "hover:border-input",
        disabled && !selected && "opacity-70",
      )}
    >
      {children}
    </div>
  );
}

export function AnswerInput({
  question,
  answer,
  onChange,
  disabled,
  verdict,
}: AnswerInputProps) {
  const groupName = useId();

  switch (question.type) {
    case "SINGLE": {
      const selectedId = answer?.type === "SINGLE" ? answer.optionId : null;
      return (
        <div role="radiogroup" aria-label={question.prompt} className="space-y-2">
          {question.options.map((option) => {
            const selected = selectedId === option.id;
            return (
              <ChoiceRow
                key={option.id}
                selected={selected}
                disabled={disabled}
                verdict={verdict}
              >
                <input
                  type="radio"
                  id={`${groupName}-${option.id}`}
                  name={groupName}
                  checked={selected}
                  disabled={disabled}
                  onChange={() => {
                    onChange({
                      type: "SINGLE",
                      questionId: question.id,
                      optionId: option.id,
                    });
                  }}
                  className="mt-1 size-4 accent-[var(--primary)]"
                />
                <Label
                  htmlFor={`${groupName}-${option.id}`}
                  className="flex-1 cursor-pointer text-base leading-relaxed font-normal"
                >
                  {option.text}
                </Label>
              </ChoiceRow>
            );
          })}
        </div>
      );
    }

    case "MULTIPLE": {
      const selectedIds = answer?.type === "MULTIPLE" ? answer.optionIds : [];
      return (
        <fieldset className="space-y-2">
          <legend className="sr-only">{question.prompt} — choose all that apply</legend>
          <p className="pb-1 text-sm text-muted-foreground">Choose all that apply.</p>
          {question.options.map((option) => {
            const selected = selectedIds.includes(option.id);
            return (
              <ChoiceRow
                key={option.id}
                selected={selected}
                disabled={disabled}
                verdict={verdict}
              >
                <Checkbox
                  id={`${groupName}-${option.id}`}
                  checked={selected}
                  disabled={disabled}
                  className="mt-1"
                  onCheckedChange={(checked) => {
                    const next = checked
                      ? [...selectedIds, option.id]
                      : selectedIds.filter((id) => id !== option.id);
                    onChange({
                      type: "MULTIPLE",
                      questionId: question.id,
                      optionIds: next,
                    });
                  }}
                />
                <Label
                  htmlFor={`${groupName}-${option.id}`}
                  className="flex-1 cursor-pointer text-base leading-relaxed font-normal"
                >
                  {option.text}
                </Label>
              </ChoiceRow>
            );
          })}
        </fieldset>
      );
    }

    case "TRUE_FALSE": {
      const value = answer?.type === "TRUE_FALSE" ? answer.value : null;
      return (
        <div role="radiogroup" aria-label={question.prompt} className="space-y-2">
          {[
            { label: "True", value: true },
            { label: "False", value: false },
          ].map((option) => (
            <ChoiceRow
              key={option.label}
              selected={value === option.value}
              disabled={disabled}
              verdict={verdict}
            >
              <input
                type="radio"
                id={`${groupName}-${option.label}`}
                name={groupName}
                checked={value === option.value}
                disabled={disabled}
                onChange={() => {
                  onChange({
                    type: "TRUE_FALSE",
                    questionId: question.id,
                    value: option.value,
                  });
                }}
                className="mt-1 size-4 accent-[var(--primary)]"
              />
              <Label
                htmlFor={`${groupName}-${option.label}`}
                className="flex-1 cursor-pointer text-base font-normal"
              >
                {option.label}
              </Label>
            </ChoiceRow>
          ))}
        </div>
      );
    }

    case "FILL_BLANK": {
      const text = answer?.type === "FILL_BLANK" ? answer.text : "";
      return (
        <div className="max-w-md">
          <Label htmlFor={groupName} className="sr-only">
            Your answer
          </Label>
          <Input
            id={groupName}
            value={text}
            disabled={disabled}
            autoComplete="off"
            placeholder="Type your answer"
            onChange={(event) => {
              onChange({
                type: "FILL_BLANK",
                questionId: question.id,
                text: event.target.value,
              });
            }}
          />
        </div>
      );
    }

    case "ORDERING": {
      const itemIds =
        answer?.type === "ORDERING" && answer.itemIds.length > 0
          ? answer.itemIds
          : question.items.map((item) => item.id);
      const byId = new Map(question.items.map((item) => [item.id, item]));
      const ordered = itemIds.map((id) => ({ id, text: byId.get(id)?.text ?? "" }));

      return (
        <div className="max-w-xl">
          <p className="pb-3 text-sm text-muted-foreground">
            Drag to reorder, or use the handle and the arrow keys.
          </p>
          <SortableList
            label={question.prompt}
            items={ordered}
            onReorder={(next) => {
              onChange({
                type: "ORDERING",
                questionId: question.id,
                itemIds: next.map((item) => item.id),
              });
            }}
          >
            {(item, index) => (
              <span className="flex items-center gap-3">
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                <span>{item.text}</span>
              </span>
            )}
          </SortableList>
        </div>
      );
    }

    case "MATCHING": {
      const matches = answer?.type === "MATCHING" ? answer.matches : [];
      // Right-hand options are shuffled deterministically by id so the answer
      // is not simply "keep them in the order shown".
      const rights = [...question.pairs].sort((a, b) => a.right.localeCompare(b.right));

      return (
        <div className="max-w-2xl space-y-2">
          <p className="pb-1 text-sm text-muted-foreground">
            Match each item on the left to one on the right.
          </p>
          {question.pairs.map((pair) => {
            const current =
              matches.find((match) => match.leftId === pair.id)?.rightId ?? "";
            return (
              <div
                key={pair.id}
                className="grid items-center gap-3 rounded-card border border-border bg-card px-4 py-3 sm:grid-cols-2"
              >
                <p className="text-base">{pair.left}</p>
                <Select
                  value={current}
                  disabled={disabled}
                  onValueChange={(value) => {
                    const next = matches.filter((match) => match.leftId !== pair.id);
                    next.push({ leftId: pair.id, rightId: toId(value) });
                    onChange({
                      type: "MATCHING",
                      questionId: question.id,
                      matches: next,
                    });
                  }}
                >
                  <SelectTrigger className="w-full" aria-label={`Match for ${pair.left}`}>
                    <SelectValue placeholder="Choose…" />
                  </SelectTrigger>
                  <SelectContent>
                    {rights.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {option.right}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            );
          })}
        </div>
      );
    }

    case "FREE_TEXT": {
      const text = answer?.type === "FREE_TEXT" ? answer.text : "";
      return (
        <div className="max-w-reading">
          <Label htmlFor={groupName} className="sr-only">
            Your answer
          </Label>
          <Textarea
            id={groupName}
            value={text}
            rows={6}
            disabled={disabled}
            placeholder="Write your answer"
            onChange={(event) => {
              onChange({
                type: "FREE_TEXT",
                questionId: question.id,
                text: event.target.value,
              });
            }}
          />
          <p className="pt-2 text-sm text-muted-foreground">
            A person marks this one, so it will not be scored straight away.
          </p>
        </div>
      );
    }
  }
}

/** True once the answer is complete enough to move on. */
export function isAnswered(question: Question, given: QuizAnswer | undefined): boolean {
  const answer = effectiveAnswer(question, given);
  if (!answer) return false;

  switch (answer.type) {
    case "SINGLE":
      return answer.optionId !== null;
    case "MULTIPLE":
      return answer.optionIds.length > 0;
    case "TRUE_FALSE":
      return answer.value !== null;
    case "FILL_BLANK":
    case "FREE_TEXT":
      return answer.text.trim().length > 0;
    case "ORDERING":
      return answer.itemIds.length > 0;
    case "MATCHING":
      return (
        question.type === "MATCHING" && answer.matches.length === question.pairs.length
      );
  }
}
