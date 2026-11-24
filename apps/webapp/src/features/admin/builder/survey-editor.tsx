"use client";

import {
  ArrowDown,
  ArrowUp,
  ChatText,
  CheckSquare,
  Plus,
  RadioButton,
  Star,
  Trash,
  X,
} from "@phosphor-icons/react/dist/ssr";
import type {
  SurveyContent,
  SurveyQuestion,
  SurveyQuestionType,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Checkbox } from "@corelearn/ui/components/checkbox";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { SettingToggle } from "@corelearn/ui/components/setting-toggle";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

import { newId } from "@/features/admin/builder/block-id";

const KINDS: { type: SurveyQuestionType; label: string; icon: PhosphorIcon }[] = [
  { type: "RATING", label: "Rating, 1 to 5", icon: Star },
  { type: "SINGLE", label: "One choice", icon: RadioButton },
  { type: "MULTIPLE", label: "Several choices", icon: CheckSquare },
  { type: "TEXT", label: "Written answer", icon: ChatText },
];

function kindOf(type: SurveyQuestionType) {
  return KINDS.find((kind) => kind.type === type) ?? KINDS[0]!;
}

function blank(type: SurveyQuestionType): SurveyQuestion {
  const base = { id: newId(), prompt: "", required: true };
  switch (type) {
    case "SINGLE":
    case "MULTIPLE":
      return {
        ...base,
        type,
        options: [
          { id: newId(), text: "" },
          { id: newId(), text: "" },
        ],
      };
    case "RATING":
      return { ...base, type, lowLabel: "Not at all", highLabel: "Very much" };
    case "TEXT":
      return { ...base, type };
  }
}

/**
 * What would stop the survey saving, in words, or null. The API checks the
 * same through the contract; this says it before anybody presses Save.
 */
export function surveyProblem(survey: SurveyContent): string | null {
  for (const [index, question] of survey.questions.entries()) {
    const which = `Question ${String(index + 1)}`;
    if (question.prompt.trim() === "") return `${which} needs something to ask.`;
    if (question.type === "SINGLE" || question.type === "MULTIPLE") {
      if (question.options.length < 2) return `${which} needs at least two choices.`;
      if (question.options.some((option) => option.text.trim() === "")) {
        return `${which} has a choice with no words.`;
      }
    }
  }
  return null;
}

/**
 * A survey's questions, edited in place like a page's blocks.
 *
 * Four kinds — a rating, one choice, several, a written answer — each
 * optional or required, and one switch for the whole survey: anonymous, or
 * named for the people who run the course. DECISIONS 217.
 */
export function SurveyEditor({
  content,
  onChange,
}: {
  content: SurveyContent;
  onChange: (next: SurveyContent) => void;
}) {
  const questions = content.questions;

  function setQuestions(next: SurveyQuestion[]) {
    onChange({ ...content, questions: next });
  }

  function update(index: number, next: SurveyQuestion) {
    setQuestions(questions.map((question, at) => (at === index ? next : question)));
  }

  function move(index: number, delta: -1 | 1) {
    const next = [...questions];
    const [moved] = next.splice(index, 1);
    if (moved) next.splice(index + delta, 0, moved);
    setQuestions(next);
  }

  return (
    <div className="space-y-5">
      <SettingToggle
        id="survey-anonymous"
        label="Anonymous"
        description={
          content.anonymous
            ? "Answers are kept without names. The results show totals and unnamed comments."
            : "Admins and this course's instructors see who gave each answer."
        }
        checked={content.anonymous}
        onChange={(anonymous) => {
          onChange({ ...content, anonymous });
        }}
        className="rounded-card border border-border px-4"
      />

      {questions.length === 0 ? (
        <p className="rounded-card border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          No questions yet. Add the first below.
        </p>
      ) : (
        <ol className="space-y-4">
          {questions.map((question, index) => (
            <QuestionCard
              key={question.id}
              question={question}
              index={index}
              total={questions.length}
              onChange={(next) => {
                update(index, next);
              }}
              onMove={(delta) => {
                move(index, delta);
              }}
              onRemove={() => {
                setQuestions(questions.filter((_, at) => at !== index));
              }}
            />
          ))}
        </ol>
      )}

      <div>
        <p className="pb-2 text-sm font-medium">Add a question</p>
        <div className="flex flex-wrap gap-2">
          {KINDS.map(({ type, label, icon: Icon }) => (
            <Button
              key={type}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setQuestions([...questions, blank(type)]);
              }}
            >
              <Icon weight={ICON_WEIGHT} aria-hidden />
              {label}
            </Button>
          ))}
        </div>
      </div>
    </div>
  );
}

function QuestionCard({
  question,
  index,
  total,
  onChange,
  onMove,
  onRemove,
}: {
  question: SurveyQuestion;
  index: number;
  total: number;
  onChange: (next: SurveyQuestion) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
}) {
  const { label, icon: Icon } = kindOf(question.type);
  const name = `Question ${String(index + 1)}, ${label}`;
  const at = `survey-${question.id}`;

  return (
    <li aria-label={name} className="rounded-card border border-border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
        <span className="flex items-center gap-2 text-sm font-medium">
          <Icon
            size={18}
            weight={ICON_WEIGHT}
            aria-hidden
            className="text-muted-foreground"
          />
          {String(index + 1)}. {label}
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Move ${name} up`}
            disabled={index === 0}
            onClick={() => {
              onMove(-1);
            }}
          >
            <ArrowUp weight={ICON_WEIGHT} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Move ${name} down`}
            disabled={index === total - 1}
            onClick={() => {
              onMove(1);
            }}
          >
            <ArrowDown weight={ICON_WEIGHT} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Delete ${name}`}
            className="text-destructive hover:text-destructive"
            onClick={onRemove}
          >
            <Trash weight={ICON_WEIGHT} />
          </Button>
        </div>
      </div>

      <div className="space-y-4 p-4">
        <div>
          <Label htmlFor={`${at}-prompt`}>Question</Label>
          <Input
            id={`${at}-prompt`}
            value={question.prompt}
            className="mt-2"
            placeholder="What would you like to know?"
            onChange={(event) => {
              onChange({ ...question, prompt: event.target.value });
            }}
          />
        </div>

        {question.type === "SINGLE" || question.type === "MULTIPLE" ? (
          <fieldset className="space-y-2">
            <legend className="pb-1 text-sm font-medium">Choices</legend>
            {question.options.map((option, optionIndex) => (
              <div key={option.id} className="flex items-center gap-2">
                <Input
                  aria-label={`Choice ${String(optionIndex + 1)} of question ${String(index + 1)}`}
                  value={option.text}
                  onChange={(event) => {
                    onChange({
                      ...question,
                      options: question.options.map((candidate) =>
                        candidate.id === option.id
                          ? { ...candidate, text: event.target.value }
                          : candidate,
                      ),
                    });
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove choice ${String(optionIndex + 1)}`}
                  disabled={question.options.length <= 2}
                  onClick={() => {
                    onChange({
                      ...question,
                      options: question.options.filter(
                        (candidate) => candidate.id !== option.id,
                      ),
                    });
                  }}
                >
                  <X weight={ICON_WEIGHT} />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                onChange({
                  ...question,
                  options: [...question.options, { id: newId(), text: "" }],
                });
              }}
            >
              <Plus weight={ICON_WEIGHT} aria-hidden />
              Add a choice
            </Button>
          </fieldset>
        ) : null}

        {question.type === "RATING" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor={`${at}-low`}>Words for 1</Label>
              <Input
                id={`${at}-low`}
                value={question.lowLabel}
                className="mt-2"
                onChange={(event) => {
                  onChange({ ...question, lowLabel: event.target.value });
                }}
              />
            </div>
            <div>
              <Label htmlFor={`${at}-high`}>Words for 5</Label>
              <Input
                id={`${at}-high`}
                value={question.highLabel}
                className="mt-2"
                onChange={(event) => {
                  onChange({ ...question, highLabel: event.target.value });
                }}
              />
            </div>
          </div>
        ) : null}

        <div className="flex items-center gap-2">
          <Checkbox
            id={`${at}-required`}
            checked={question.required}
            onCheckedChange={(checked) => {
              onChange({ ...question, required: checked === true });
            }}
          />
          <Label htmlFor={`${at}-required`} className="cursor-pointer font-normal">
            Needs an answer
          </Label>
        </div>
      </div>
    </li>
  );
}
