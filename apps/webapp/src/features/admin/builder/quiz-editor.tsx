"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { Plus, Trash, Warning } from "@phosphor-icons/react/dist/ssr";
import { useAuthoredQuiz, useSaveQuiz } from "@corelearn/api-client";
import {
  toId,
  type FeedbackMode,
  type Question,
  type QuestionType,
  type Quiz,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Separator } from "@corelearn/ui/components/separator";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { Textarea } from "@corelearn/ui/components/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import type { EditorHandle } from "@/features/admin/builder/unit-editor";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";
import { starterField } from "@/features/admin/builder/starter-field";

export const QUESTION_LABELS: Record<QuestionType, string> = {
  SINGLE: "One right answer",
  MULTIPLE: "Several right answers",
  TRUE_FALSE: "True or false",
  FILL_BLANK: "Fill the blank",
  MATCHING: "Matching pairs",
  ORDERING: "Put in order",
  FREE_TEXT: "Written answer",
};

const QUESTION_ORDER: QuestionType[] = [
  "SINGLE",
  "MULTIPLE",
  "TRUE_FALSE",
  "FILL_BLANK",
  "ORDERING",
  "MATCHING",
  "FREE_TEXT",
];

/** A new question of the chosen type, valid from the moment it exists. */
export function blankQuestion(type: QuestionType, index: number): Question {
  const id = toId(`q_${String(Date.now())}_${String(index)}`);
  const base = { id, prompt: "New question", explanation: null, points: 10 };

  switch (type) {
    case "SINGLE":
      return {
        ...base,
        type: "SINGLE",
        options: [
          { id: toId(`${id}_o0`), text: "First option" },
          { id: toId(`${id}_o1`), text: "Second option" },
        ],
        correctOptionId: toId(`${id}_o0`),
      };
    case "MULTIPLE":
      return {
        ...base,
        type: "MULTIPLE",
        options: [
          { id: toId(`${id}_o0`), text: "First option" },
          { id: toId(`${id}_o1`), text: "Second option" },
        ],
        correctOptionIds: [toId(`${id}_o0`)],
      };
    case "TRUE_FALSE":
      return { ...base, type: "TRUE_FALSE", correctAnswer: true };
    case "FILL_BLANK":
      return { ...base, type: "FILL_BLANK", acceptedAnswers: ["answer"] };
    case "ORDERING":
      return {
        ...base,
        type: "ORDERING",
        items: [
          { id: toId(`${id}_i0`), text: "First step" },
          { id: toId(`${id}_i1`), text: "Second step" },
        ],
      };
    case "MATCHING":
      return {
        ...base,
        type: "MATCHING",
        pairs: [
          { id: toId(`${id}_p0`), left: "Left", right: "Right" },
          { id: toId(`${id}_p1`), left: "Another", right: "Its match" },
        ],
      };
    case "FREE_TEXT":
      return { ...base, type: "FREE_TEXT", sampleAnswer: null };
  }
}

/**
 * The answer key, per question type.
 *
 * Which option is correct is edited where the option is written, not in a
 * separate "answers" step — an author choosing between four options they
 * cannot see is an author who picks the wrong one.
 */
export function AnswerFields({
  question,
  onChange,
}: {
  question: Question;
  onChange: (next: Question) => void;
}) {
  // The option "Add an option" just made, so its field takes the focus as it
  // appears — typing straight away writes the option instead of pressing the
  // still-focused button again.
  const focusOption = useRef<string | null>(null);

  switch (question.type) {
    case "SINGLE":
    case "MULTIPLE": {
      const multiple = question.type === "MULTIPLE";
      const correct = multiple
        ? new Set(question.correctOptionIds)
        : new Set([question.correctOptionId]);

      return (
        <fieldset className="space-y-2">
          <legend className="pb-1 text-sm font-medium">
            Options — tick the {multiple ? "right ones" : "right one"}
          </legend>

          {question.options.map((option, index) => (
            <div key={option.id} className="flex items-center gap-3">
              <input
                type={multiple ? "checkbox" : "radio"}
                name={`correct-${question.id}`}
                aria-label={`Option ${String(index + 1)} is correct`}
                checked={correct.has(option.id)}
                className="size-4 shrink-0 accent-[var(--primary)]"
                onChange={(event) => {
                  if (question.type === "MULTIPLE") {
                    const next = event.target.checked
                      ? [...question.correctOptionIds, option.id]
                      : question.correctOptionIds.filter((id) => id !== option.id);
                    onChange({ ...question, correctOptionIds: next });
                  } else if (question.type === "SINGLE") {
                    onChange({ ...question, correctOptionId: option.id });
                  }
                }}
              />
              <Input
                ref={(input) => {
                  if (input && focusOption.current === option.id) {
                    focusOption.current = null;
                    input.focus();
                  }
                }}
                {...starterField(option.text)}
                aria-label={`Option ${String(index + 1)}`}
                onChange={(event) => {
                  const options = question.options.map((item) =>
                    item.id === option.id ? { ...item, text: event.target.value } : item,
                  );
                  onChange(
                    question.type === "MULTIPLE"
                      ? { ...question, options }
                      : { ...question, options },
                  );
                }}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove option ${String(index + 1)}`}
                disabled={question.options.length <= 2}
                onClick={() => {
                  const options = question.options.filter(
                    (item) => item.id !== option.id,
                  );
                  if (question.type === "MULTIPLE") {
                    onChange({
                      ...question,
                      options,
                      correctOptionIds: question.correctOptionIds.filter(
                        (id) => id !== option.id,
                      ),
                    });
                  } else if (question.type === "SINGLE") {
                    onChange({
                      ...question,
                      options,
                      correctOptionId:
                        question.correctOptionId === option.id
                          ? (options[0]?.id ?? question.correctOptionId)
                          : question.correctOptionId,
                    });
                  }
                }}
              >
                <Trash weight={ICON_WEIGHT} />
              </Button>
            </div>
          ))}

          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const option = {
                id: toId(`${question.id}_o${String(Date.now())}`),
                text: "Another option",
              };
              focusOption.current = option.id;
              onChange({ ...question, options: [...question.options, option] });
            }}
          >
            <Plus weight={ICON_WEIGHT} aria-hidden />
            Add an option
          </Button>
        </fieldset>
      );
    }

    case "TRUE_FALSE":
      return (
        <div className="max-w-40">
          <Label htmlFor={`tf-${question.id}`}>The right answer</Label>
          <Select
            value={question.correctAnswer ? "true" : "false"}
            onValueChange={(value) => {
              onChange({ ...question, correctAnswer: value === "true" });
            }}
          >
            <SelectTrigger id={`tf-${question.id}`} className="mt-2 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="true">True</SelectItem>
              <SelectItem value="false">False</SelectItem>
            </SelectContent>
          </Select>
        </div>
      );

    case "FILL_BLANK":
      return (
        <div>
          <Label htmlFor={`fill-${question.id}`}>Accepted answers</Label>
          <p className="pt-1 pb-2 text-sm text-muted-foreground">
            One per line. Matched without regard to case or surrounding spaces.
          </p>
          <Textarea
            id={`fill-${question.id}`}
            rows={3}
            value={question.acceptedAnswers.join("\n")}
            onChange={(event) => {
              const acceptedAnswers = event.target.value
                .split("\n")
                .map((line) => line.trim())
                .filter((line) => line.length > 0);
              onChange({
                ...question,
                acceptedAnswers:
                  acceptedAnswers.length > 0 ? acceptedAnswers : ["answer"],
              });
            }}
          />
        </div>
      );

    case "ORDERING":
      return (
        <fieldset className="space-y-2">
          <legend className="pb-1 text-sm font-medium">
            Steps, in the right order — learners see them shuffled
          </legend>
          {question.items.map((item, index) => (
            <div key={item.id} className="flex items-center gap-3">
              <span className="w-5 shrink-0 text-sm text-muted-foreground tabular-nums">
                {index + 1}
              </span>
              <Input
                value={item.text}
                aria-label={`Step ${String(index + 1)}`}
                onChange={(event) => {
                  onChange({
                    ...question,
                    items: question.items.map((entry) =>
                      entry.id === item.id
                        ? { ...entry, text: event.target.value }
                        : entry,
                    ),
                  });
                }}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove step ${String(index + 1)}`}
                disabled={question.items.length <= 2}
                onClick={() => {
                  onChange({
                    ...question,
                    items: question.items.filter((entry) => entry.id !== item.id),
                  });
                }}
              >
                <Trash weight={ICON_WEIGHT} />
              </Button>
            </div>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange({
                ...question,
                items: [
                  ...question.items,
                  {
                    id: toId(`${question.id}_i${String(Date.now())}`),
                    text: "Next step",
                  },
                ],
              });
            }}
          >
            <Plus weight={ICON_WEIGHT} aria-hidden />
            Add a step
          </Button>
        </fieldset>
      );

    case "MATCHING":
      return (
        <fieldset className="space-y-2">
          <legend className="pb-1 text-sm font-medium">Pairs</legend>
          {question.pairs.map((pair, index) => (
            <div key={pair.id} className="flex items-center gap-2">
              <Input
                value={pair.left}
                aria-label={`Left of pair ${String(index + 1)}`}
                onChange={(event) => {
                  onChange({
                    ...question,
                    pairs: question.pairs.map((entry) =>
                      entry.id === pair.id
                        ? { ...entry, left: event.target.value }
                        : entry,
                    ),
                  });
                }}
              />
              <span aria-hidden className="text-muted-foreground">
                →
              </span>
              <Input
                value={pair.right}
                aria-label={`Right of pair ${String(index + 1)}`}
                onChange={(event) => {
                  onChange({
                    ...question,
                    pairs: question.pairs.map((entry) =>
                      entry.id === pair.id
                        ? { ...entry, right: event.target.value }
                        : entry,
                    ),
                  });
                }}
              />
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove pair ${String(index + 1)}`}
                disabled={question.pairs.length <= 2}
                onClick={() => {
                  onChange({
                    ...question,
                    pairs: question.pairs.filter((entry) => entry.id !== pair.id),
                  });
                }}
              >
                <Trash weight={ICON_WEIGHT} />
              </Button>
            </div>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange({
                ...question,
                pairs: [
                  ...question.pairs,
                  {
                    id: toId(`${question.id}_p${String(Date.now())}`),
                    left: "Left",
                    right: "Right",
                  },
                ],
              });
            }}
          >
            <Plus weight={ICON_WEIGHT} aria-hidden />
            Add a pair
          </Button>
        </fieldset>
      );

    case "FREE_TEXT":
      return (
        <div>
          <Label htmlFor={`sample-${question.id}`}>What a good answer looks like</Label>
          <p className="pt-1 pb-2 text-sm text-muted-foreground">
            For whoever marks it. Learners never see this, and the question is left out of
            the automatic score.
          </p>
          <Textarea
            id={`sample-${question.id}`}
            rows={3}
            value={question.sampleAnswer ?? ""}
            onChange={(event) => {
              onChange({
                ...question,
                sampleAnswer:
                  event.target.value.trim() === "" ? null : event.target.value,
              });
            }}
          />
        </div>
      );
  }
}

function QuestionCard({
  question,
  index,
  onChange,
  onRemove,
}: {
  question: Question;
  index: number;
  onChange: (next: Question) => void;
  onRemove: () => void;
}) {
  return (
    <li className="space-y-4 rounded-card border border-border bg-card p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="pb-1 text-xs text-muted-foreground">
            Question {index + 1} · {QUESTION_LABELS[question.type]}
          </p>
          <Label htmlFor={`prompt-${question.id}`} className="sr-only">
            Question {index + 1}
          </Label>
          <Textarea
            id={`prompt-${question.id}`}
            rows={2}
            {...starterField(question.prompt)}
            onChange={(event) => {
              onChange({ ...question, prompt: event.target.value });
            }}
          />
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Remove question ${String(index + 1)}`}
          onClick={onRemove}
        >
          <Trash weight={ICON_WEIGHT} />
        </Button>
      </div>

      <AnswerFields question={question} onChange={onChange} />

      <Separator />

      <div className="flex flex-wrap items-end gap-4">
        <div className="max-w-28">
          <Label htmlFor={`points-${question.id}`}>Points</Label>
          <Input
            id={`points-${question.id}`}
            type="number"
            min={1}
            value={question.points}
            className="mt-2"
            onChange={(event) => {
              onChange({
                ...question,
                points: Math.max(1, Number(event.target.value) || 1),
              });
            }}
          />
        </div>
        <div className="min-w-56 flex-1">
          <Label htmlFor={`explain-${question.id}`}>Why, shown after answering</Label>
          <Input
            id={`explain-${question.id}`}
            value={question.explanation ?? ""}
            className="mt-2"
            placeholder="Optional, but it is the part that teaches"
            onChange={(event) => {
              onChange({
                ...question,
                explanation: event.target.value.trim() === "" ? null : event.target.value,
              });
            }}
          />
        </div>
      </div>
    </li>
  );
}

function EditorSkeleton() {
  return (
    <div className="space-y-4" aria-busy>
      <Skeleton className="h-24 w-full rounded-card" />
      <Skeleton className="h-48 w-full rounded-card" />
    </div>
  );
}

/**
 * Authoring a quiz, in the builder's main pane.
 *
 * The whole quiz is held as a draft and saved in one go, which matches the
 * `save` endpoint and means a half-written question never reaches a learner.
 * Saving discards existing attempts — the marks were against questions that no
 * longer exist — and the warning says so before you press it rather than after.
 */
export function QuizEditor({
  quizId,
  courseId,
  handle,
  onDirtyChange,
}: {
  quizId: string;
  courseId: string;
  handle?: Ref<EditorHandle>;
  /** Told whenever there starts or stops being something to lose. */
  onDirtyChange: (dirty: boolean) => void;
}) {
  const quiz = useAuthoredQuiz(quizId);
  const saveQuiz = useSaveQuiz(courseId);
  const [draft, setDraft] = useState<Quiz | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  // A draft exists from the first keystroke, so it is the honest answer to
  // "is there anything to lose" without diffing a whole list of questions.
  const dirty = draft !== null;
  useUnsavedChangesWarning(dirty);

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(
    () => () => {
      onDirtyChange(false);
    },
    [onDirtyChange],
  );

  // The server's copy until the first edit; the draft from then on. No effect
  // syncing the two, so a save landing cannot clobber what is being typed.
  const current = draft ?? quiz.data ?? null;

  function edit(next: Quiz) {
    setDraft(next);
    setJustSaved(false);
  }

  async function save() {
    if (!draft) return;
    await saveQuiz.mutateAsync({
      quizId: draft.id,
      title: draft.title,
      passMark: draft.passMark,
      timeLimitSeconds: draft.timeLimitSeconds,
      attemptsAllowed: draft.attemptsAllowed,
      shuffleQuestions: draft.shuffleQuestions,
      feedbackMode: draft.feedbackMode,
      questions: draft.questions,
    });
    // The saved quiz is in the cache now (useSaveQuiz puts it there), so
    // dropping the draft shows exactly what was saved. Unless more was written
    // while it was saving, which is still to save.
    setDraft((current) => (current === draft ? null : current));
    setJustSaved(true);
  }

  useImperativeHandle(handle, () => ({ save }));

  if (quiz.isPending || !current) return <EditorSkeleton />;

  return (
    <div className="flex flex-col">
      <div className="space-y-5 pb-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div>
            <Label htmlFor="quiz-title">Title</Label>
            <Input
              id="quiz-title"
              value={current.title}
              className="mt-2"
              onChange={(event) => {
                edit({ ...current, title: event.target.value });
              }}
            />
          </div>
          <div>
            <Label htmlFor="quiz-pass">Pass mark</Label>
            <div className="mt-2 flex items-center gap-2">
              <Input
                id="quiz-pass"
                type="number"
                min={1}
                max={100}
                value={current.passMark}
                onChange={(event) => {
                  edit({
                    ...current,
                    passMark: Math.min(100, Math.max(1, Number(event.target.value) || 1)),
                  });
                }}
              />
              <span className="text-sm text-muted-foreground">%</span>
            </div>
          </div>
          <div>
            <Label htmlFor="quiz-attempts">Attempts allowed</Label>
            <Input
              id="quiz-attempts"
              type="number"
              min={1}
              value={current.attemptsAllowed ?? ""}
              className="mt-2"
              placeholder="Unlimited"
              onChange={(event) => {
                const value = Number(event.target.value);
                edit({
                  ...current,
                  attemptsAllowed:
                    event.target.value === "" || value < 1 ? null : Math.floor(value),
                });
              }}
            />
          </div>
          <div>
            <Label htmlFor="quiz-feedback">Feedback</Label>
            <Select
              value={current.feedbackMode}
              onValueChange={(value) => {
                edit({ ...current, feedbackMode: value as FeedbackMode });
              }}
            >
              <SelectTrigger id="quiz-feedback" className="mt-2 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="INSTANT">As they go</SelectItem>
                <SelectItem value="AFTER_SUBMIT">After they submit</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <Separator />

        {current.questions.length === 0 ? (
          <p className="rounded-card border border-warning-foreground/30 bg-warning-soft px-4 py-3 text-sm text-warning-foreground">
            <Warning
              size={14}
              weight={ICON_WEIGHT}
              aria-hidden
              className="mr-1.5 inline align-[-2px]"
            />
            A quiz with no questions blocks the course from publishing.
          </p>
        ) : (
          <ul className="space-y-4">
            {current.questions.map((question, index) => (
              <QuestionCard
                key={question.id}
                question={question}
                index={index}
                onChange={(next) => {
                  edit({
                    ...current,
                    questions: current.questions.map((item) =>
                      item.id === question.id ? next : item,
                    ),
                  });
                }}
                onRemove={() => {
                  edit({
                    ...current,
                    questions: current.questions.filter(
                      (item) => item.id !== question.id,
                    ),
                  });
                }}
              />
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor="add-question" className="sr-only">
            Add a question
          </Label>
          <Select
            value=""
            onValueChange={(value) => {
              edit({
                ...current,
                questions: [
                  ...current.questions,
                  blankQuestion(value as QuestionType, current.questions.length),
                ],
              });
            }}
          >
            <SelectTrigger id="add-question" className="w-56">
              <SelectValue placeholder="Add a question…" />
            </SelectTrigger>
            <SelectContent>
              {QUESTION_ORDER.map((type) => (
                <SelectItem key={type} value={type}>
                  {QUESTION_LABELS[type]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Pinned, like the lesson editor's, so Save is in reach of question ten. */}
      <div className="sticky bottom-0 space-y-2 border-t border-border bg-background/95 py-3 backdrop-blur">
        {saveQuiz.error ? (
          <p role="alert" className="text-sm text-destructive">
            {saveQuiz.error.message}
          </p>
        ) : null}
        {draft ? (
          <p className="text-sm text-muted-foreground">
            Attempts already submitted keep their answers and marks. Your changes apply to
            attempts submitted after you save.
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <Button
            disabled={draft === null || saveQuiz.isPending}
            onClick={() => {
              // The error is on the mutation and shown above; nothing to add.
              save().catch(() => undefined);
            }}
          >
            {saveQuiz.isPending ? "Saving…" : "Save the quiz"}
          </Button>
          {draft ? (
            <Button
              variant="ghost"
              disabled={saveQuiz.isPending}
              onClick={() => {
                setDraft(null);
              }}
            >
              Discard changes
            </Button>
          ) : null}
          <p aria-live="polite" className="text-sm text-muted-foreground">
            {draft ? "Unsaved changes" : justSaved ? "Saved" : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
