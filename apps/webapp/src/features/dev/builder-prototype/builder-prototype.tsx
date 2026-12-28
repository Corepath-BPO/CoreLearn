"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  BookOpenText,
  CaretDoubleLeft,
  CaretDoubleRight,
  ChatCircleText,
  CheckCircle,
  CheckSquare,
  ClipboardText,
  DotsThree,
  Eye,
  FileArrowUp,
  GearSix,
  ListChecks,
  ListNumbers,
  PencilSimpleLine,
  Plus,
  Rows,
  SquaresFour,
  Trash,
  ToggleLeft,
  ArrowsDownUp,
  TextT,
  Warning,
  X,
} from "@phosphor-icons/react/dist/ssr";

import { type Question, type QuestionType } from "@corelearn/contracts";
import {
  AutosaveIndicator,
  type AutosaveState,
} from "@corelearn/ui/components/autosave-indicator";
import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@corelearn/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@corelearn/ui/components/dropdown-menu";
import { InlineEditableText } from "@corelearn/ui/components/inline-editable-text";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@corelearn/ui/components/sheet";
import { Textarea } from "@corelearn/ui/components/textarea";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { BlockPage } from "@/features/admin/builder/block-page";
import { BlockToolbar } from "@/features/admin/builder/block-toolbar";
import {
  AnswerFields,
  QUESTION_LABELS,
  blankQuestion,
} from "@/features/admin/builder/quiz-editor";
import { starterField } from "@/features/admin/builder/starter-field";
import { partsOf } from "@/features/player/lesson-parts";
import { UnitPage } from "@/features/player/unit-page";

import {
  KIND_NAMES,
  PROTO_GROUPS,
  isEmptyLesson,
  lessonName,
  newCourse,
  newLesson,
  publishProblems,
  type LessonKind,
  type ProtoCourse,
  type ProtoLesson,
} from "./prototype-state";

const KIND_ICON: Record<LessonKind, PhosphorIcon> = {
  LESSON: BookOpenText,
  QUIZ: ListChecks,
  ASSIGNMENT: ClipboardText,
  SURVEY: ChatCircleText,
};

const QUESTION_ICON: Record<QuestionType, PhosphorIcon> = {
  SINGLE: CheckCircle,
  MULTIPLE: CheckSquare,
  TRUE_FALSE: ToggleLeft,
  FILL_BLANK: TextT,
  MATCHING: SquaresFour,
  ORDERING: ArrowsDownUp,
  FREE_TEXT: PencilSimpleLine,
};

const QUESTION_HINT: Record<QuestionType, string> = {
  SINGLE: "Learners pick the one right answer.",
  MULTIPLE: "Learners pick every right answer.",
  TRUE_FALSE: "A statement learners mark true or false.",
  FILL_BLANK: "A sentence with a word missing.",
  MATCHING: "Pairs learners match up.",
  ORDERING: "Steps learners put in order.",
  FREE_TEXT: "Learners write an answer, and you mark it.",
};

const QUESTION_TYPES: QuestionType[] = [
  "SINGLE",
  "MULTIPLE",
  "TRUE_FALSE",
  "FILL_BLANK",
  "MATCHING",
  "ORDERING",
  "FREE_TEXT",
];

/**
 * The course builder redesign, clickable. COR-8, step 1 (COR-2 plan, section 3).
 *
 * Start screen, then the full-window editor: the outline on the left, a
 * lesson as one page of blocks with the block toolbar along the bottom, a
 * quiz with question types on the same toolbar, "✓ Saved" in place of Save
 * buttons, Preview in the learner's player, and Publish… as one dialog with
 * the checklist and assigning in it. Everything is held in this browser tab.
 */
export function BuilderPrototype() {
  const [course, setCourse] = useState<ProtoCourse | null>(null);
  if (course === null) {
    return (
      <StartScreen
        onStart={(title) => {
          setCourse(newCourse(title));
        }}
      />
    );
  }
  return (
    <Builder
      course={course}
      onCourse={setCourse}
      onBack={() => {
        setCourse(null);
      }}
    />
  );
}

/* ------------------------------------------------------------------ start */

type StartWay = "scratch" | "template" | "import";

function StartScreen({ onStart }: { onStart: (title: string) => void }) {
  const [way, setWay] = useState<StartWay>("scratch");
  const [title, setTitle] = useState("");
  const ways: { id: StartWay; title: string; line: string; icon: PhosphorIcon }[] = [
    {
      id: "scratch",
      title: "Start from scratch",
      line: "An empty course. Add lessons as you go.",
      icon: PencilSimpleLine,
    },
    {
      id: "template",
      title: "Use a template",
      line: "A self-paced course or an onboarding programme, ready to fill in.",
      icon: Rows,
    },
    {
      id: "import",
      title: "Import a document",
      line: "A Word file split into lessons at its headings, or a PDF as a lesson.",
      icon: FileArrowUp,
    },
  ];
  const ready = title.trim() !== "";

  return (
    <main className="mx-auto flex min-h-dvh max-w-4xl flex-col justify-center gap-8 px-4 py-10 sm:px-6">
      <div>
        <p className="text-sm text-muted-foreground">New course</p>
        <h1 className="mt-1 font-display text-3xl sm:text-4xl">How do you want to start?</h1>
      </div>

      <div role="radiogroup" aria-label="How to start" className="grid gap-3 sm:grid-cols-3">
        {ways.map((option) => {
          const Icon = option.icon;
          const chosen = way === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={chosen}
              onClick={() => {
                setWay(option.id);
              }}
              className={cn(
                "flex flex-col items-start gap-2 rounded-card border p-4 text-left transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                chosen
                  ? "border-primary bg-primary-soft/40 ring-1 ring-primary"
                  : "border-border bg-card hover:bg-muted",
              )}
            >
              <Icon size={24} weight={ICON_WEIGHT} aria-hidden className="text-primary-strong" />
              <span className="font-medium">{option.title}</span>
              <span className="text-sm text-pretty text-muted-foreground">{option.line}</span>
            </button>
          );
        })}
      </div>

      {way === "scratch" ? (
        <form
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            if (ready) onStart(title.trim());
          }}
        >
          <div className="flex-1">
            <Label htmlFor="start-title">Course title</Label>
            <Input
              id="start-title"
              // eslint-disable-next-line jsx-a11y/no-autofocus -- the one field on the screen.
              autoFocus
              value={title}
              placeholder="e.g. Handling customer complaints"
              className="mt-2"
              onChange={(event) => {
                setTitle(event.target.value);
              }}
            />
          </div>
          <Button type="submit" disabled={!ready}>
            Start building
          </Button>
        </form>
      ) : (
        <p className="rounded-card border border-dashed border-border p-4 text-sm text-muted-foreground">
          Not in this prototype: templates come in phase 2 and importing in phase 3. Pick
          &ldquo;Start from scratch&rdquo; to try the editor.
        </p>
      )}
    </main>
  );
}

/* ---------------------------------------------------------------- builder */

function useAutosave(): [AutosaveState, () => void] {
  const [state, setState] = useState<AutosaveState>("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  return [
    state,
    () => {
      setState("saving");
      if (timer.current) clearTimeout(timer.current);
      // The build debounces the unit PATCH by about this much.
      timer.current = setTimeout(() => {
        setState("saved");
      }, 800);
    },
  ];
}

function Builder({
  course,
  onCourse,
  onBack,
}: {
  course: ProtoCourse;
  onCourse: (next: ProtoCourse) => void;
  onBack: () => void;
}) {
  const [openId, setOpenId] = useState<string>(
    () => course.modules[0]?.lessons[0]?.id ?? "",
  );
  const [fresh, setFresh] = useState<string | null>(openId);
  const [outlineOpen, setOutlineOpen] = useState(true);
  // Phone: the outline or the page, one at a time.
  const [phoneView, setPhoneView] = useState<"outline" | "page">("page");
  const [saveState, markSaving] = useAutosave();
  const [options, setOptions] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [preview, setPreview] = useState(false);
  const [published, setPublished] = useState<string | null>(null);

  function change(next: ProtoCourse) {
    onCourse(next);
    markSaving();
  }

  function setLesson(next: ProtoLesson) {
    change({
      ...course,
      modules: course.modules.map((module) => ({
        ...module,
        lessons: module.lessons.map((lesson) => (lesson.id === next.id ? next : lesson)),
      })),
    });
  }

  function add(kind: LessonKind | "MODULE") {
    if (kind === "MODULE") {
      const lesson = newLesson("LESSON");
      change({
        ...course,
        modules: [
          ...course.modules,
          {
            id: lesson.id + "-m",
            title: `Module ${String(course.modules.length + 1)}`,
            lessons: [lesson],
          },
        ],
      });
      open(lesson.id, true);
      return;
    }
    const lesson = newLesson(kind);
    const modules = [...course.modules];
    // Into the module of the open lesson, or the last one.
    const at = Math.max(
      0,
      modules.findIndex((module) => module.lessons.some((item) => item.id === openId)),
    );
    const target = modules[at];
    if (!target) return;
    const index = target.lessons.findIndex((item) => item.id === openId);
    const lessons = [...target.lessons];
    lessons.splice(index === -1 ? lessons.length : index + 1, 0, lesson);
    modules[at] = { ...target, lessons };
    change({ ...course, modules });
    open(lesson.id, true);
  }

  function open(id: string, isNew = false) {
    setOpenId(id);
    setFresh(isNew ? id : null);
    setPhoneView("page");
    setPreview(false);
  }

  const located = course.modules
    .flatMap((module) => module.lessons.map((lesson) => ({ module, lesson })))
    .find(({ lesson }) => lesson.id === openId);

  return (
    <div className="flex h-dvh flex-col bg-background">
      {/* Top bar */}
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-2 sm:px-3">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBack}
          aria-label="Back to courses"
        >
          <ArrowLeft weight={ICON_WEIGHT} aria-hidden />
          <span className="hidden sm:inline">Courses</span>
        </Button>
        <span aria-hidden className="hidden h-6 w-px bg-border sm:block" />
        <div className="min-w-0 flex-1 sm:flex-none">
          <InlineEditableText
            value={course.title}
            label="Course title"
            textClassName="truncate font-medium"
            onValueChange={(title) => {
              change({ ...course, title: title.trim() || course.title });
            }}
          />
        </div>
        <Badge variant={course.status === "PUBLISHED" ? "default" : "outline"}>
          {course.status === "PUBLISHED" ? "Published" : "Draft"}
        </Badge>
        <AutosaveIndicator
          state={saveState}
          {...(saveState === "idle" ? { detail: "Saves as you type" } : {})}
          className="hidden sm:inline-flex"
        />
        <div className="ml-auto hidden items-center gap-2 md:flex">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setOptions(true);
            }}
          >
            <GearSix weight={ICON_WEIGHT} aria-hidden />
            Options
          </Button>
          <Button
            type="button"
            variant={preview ? "secondary" : "outline"}
            size="sm"
            aria-pressed={preview}
            onClick={() => {
              setPreview(!preview);
            }}
          >
            <Eye weight={ICON_WEIGHT} aria-hidden />
            {preview ? "Back to editing" : "Preview"}
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setPublishing(true);
            }}
          >
            {course.status === "PUBLISHED" ? "Assign people…" : "Publish…"}
          </Button>
        </div>
        <AutosaveIndicator
          state={saveState}
          {...(saveState === "idle" ? { detail: "" } : {})}
          className="sm:hidden"
        />
      </header>

      {published ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border bg-primary-soft/50 px-4 py-2 text-sm"
        >
          <CheckCircle weight="fill" aria-hidden className="text-primary-strong" />
          <span className="font-medium">{published}</span>
          <span className="text-muted-foreground">
            Edits to a published course: the owner decides (COR-2, Q2) before this ships.
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Dismiss"
            className="ml-auto"
            onClick={() => {
              setPublished(null);
            }}
          >
            <X weight={ICON_WEIGHT} />
          </Button>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1">
        {/* Outline */}
        <aside
          aria-label="Course outline"
          className={cn(
            "min-h-0 shrink-0 flex-col border-r border-border bg-muted/30",
            phoneView === "outline" ? "flex w-full" : "hidden",
            outlineOpen ? "md:flex md:w-72" : "md:hidden",
          )}
        >
          <div className="flex items-center justify-between px-3 pt-3 pb-1">
            <p className="text-sm font-medium text-muted-foreground">Outline</p>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Hide the outline"
              className="hidden md:inline-flex"
              onClick={() => {
                setOutlineOpen(false);
              }}
            >
              <CaretDoubleLeft weight={ICON_WEIGHT} />
            </Button>
          </div>
          <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            {course.modules.map((module) => (
              <section key={module.id} className="pt-2">
                <div className="px-2 pb-1">
                  <InlineEditableText
                    value={module.title}
                    label="Module title"
                    textClassName="text-sm font-semibold"
                    onValueChange={(title) => {
                      change({
                        ...course,
                        modules: course.modules.map((item) =>
                          item.id === module.id
                            ? { ...item, title: title.trim() || item.title }
                            : item,
                        ),
                      });
                    }}
                  />
                </div>
                <ol className="space-y-0.5">
                  {module.lessons.map((lesson) => {
                    const Icon = KIND_ICON[lesson.kind];
                    const current = lesson.id === openId;
                    const empty = isEmptyLesson(lesson);
                    return (
                      <li key={lesson.id}>
                        <button
                          type="button"
                          aria-current={current ? "page" : undefined}
                          onClick={() => {
                            open(lesson.id);
                          }}
                          className={cn(
                            "flex w-full items-center gap-2 rounded-control px-2 py-2 text-left text-sm transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                            current
                              ? "bg-primary-soft font-medium text-primary-soft-foreground"
                              : "hover:bg-muted",
                          )}
                        >
                          <Icon size={16} weight={ICON_WEIGHT} aria-hidden className="shrink-0" />
                          <span
                            className={cn(
                              "min-w-0 flex-1 truncate",
                              lesson.title.trim() === "" && "text-muted-foreground italic",
                            )}
                          >
                            {lessonName(lesson)}
                          </span>
                          {empty ? (
                            <span className="shrink-0 text-xs text-muted-foreground">Empty</span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </nav>
          <div className="border-t border-border p-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" size="sm" className="w-full">
                  <Plus weight={ICON_WEIGHT} aria-hidden />
                  Add
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="w-56"
                // The new lesson's title takes the cursor, not this button.
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                }}
              >
                {(["LESSON", "QUIZ", "ASSIGNMENT", "SURVEY"] as const).map((kind) => {
                  const Icon = KIND_ICON[kind];
                  return (
                    <DropdownMenuItem
                      key={kind}
                      onSelect={() => {
                        add(kind);
                      }}
                    >
                      <Icon weight={ICON_WEIGHT} aria-hidden />
                      {KIND_NAMES[kind]}
                    </DropdownMenuItem>
                  );
                })}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    add("MODULE");
                  }}
                >
                  <Rows weight={ICON_WEIGHT} aria-hidden />
                  Module
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </aside>

        {/* The page */}
        <main
          className={cn(
            "relative min-h-0 min-w-0 flex-1 overflow-y-auto",
            phoneView === "outline" && "hidden md:block",
          )}
        >
          {!outlineOpen ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Show the outline"
              className="absolute top-3 left-3 z-10 hidden md:inline-flex"
              onClick={() => {
                setOutlineOpen(true);
              }}
            >
              <CaretDoubleRight weight={ICON_WEIGHT} />
            </Button>
          ) : null}
          {located ? (
            preview ? (
              <LessonPreview lesson={located.lesson} />
            ) : (
              <div className="mx-auto flex min-h-full max-w-6xl flex-col px-4 pt-4 sm:px-8 sm:pt-8">
                <div className="mx-auto flex w-full max-w-3xl items-center gap-2 pb-2 text-sm text-muted-foreground">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="-ml-2 md:hidden"
                    onClick={() => {
                      setPhoneView("outline");
                    }}
                  >
                    <ArrowLeft weight={ICON_WEIGHT} aria-hidden />
                    Outline
                  </Button>
                  <span className="hidden md:inline">
                    {located.module.title} › {KIND_NAMES[located.lesson.kind]}
                  </span>
                </div>
                <LessonEditor
                  key={located.lesson.id}
                  lesson={located.lesson}
                  fresh={fresh === located.lesson.id}
                  onChange={setLesson}
                  onRemove={() => {
                    const modules = course.modules.map((module) => ({
                      ...module,
                      lessons: module.lessons.filter((item) => item.id !== openId),
                    }));
                    change({ ...course, modules });
                    const first = modules.flatMap((module) => module.lessons)[0];
                    if (first) open(first.id);
                    else setPhoneView("outline");
                  }}
                />
              </div>
            )
          ) : (
            <p className="p-8 text-muted-foreground">
              Pick a lesson in the outline, or add one.
            </p>
          )}
        </main>
      </div>

      {/* Phone: the course's actions along the bottom */}
      <nav
        aria-label="Course"
        className="grid shrink-0 grid-cols-3 gap-2 border-t border-border p-2 md:hidden"
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setOptions(true);
          }}
        >
          <GearSix weight={ICON_WEIGHT} aria-hidden />
          Options
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={preview}
          onClick={() => {
            setPreview(!preview);
            setPhoneView("page");
          }}
        >
          <Eye weight={ICON_WEIGHT} aria-hidden />
          {preview ? "Edit" : "Preview"}
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={() => {
            setPublishing(true);
          }}
        >
          {course.status === "PUBLISHED" ? "Assign…" : "Publish…"}
        </Button>
      </nav>

      <OptionsSheet open={options} onOpenChange={setOptions} course={course} onCourse={change} />
      <PublishDialog
        open={publishing}
        onOpenChange={setPublishing}
        course={course}
        onCourse={change}
        onOpenLesson={(id) => {
          setPublishing(false);
          open(id);
        }}
        onPublished={setPublished}
      />
    </div>
  );
}

/* ----------------------------------------------------------------- lesson */

function LessonEditor({
  lesson,
  fresh,
  onChange,
  onRemove,
}: {
  lesson: ProtoLesson;
  fresh: boolean;
  onChange: (next: ProtoLesson) => void;
  onRemove: () => void;
}) {
  const noun = KIND_NAMES[lesson.kind].toLowerCase();
  const titleRef = useRef<HTMLInputElement>(null);
  // A lesson just made starts at its title. After the Add menu has closed and
  // let go of the focus, so a tick later rather than on mount.
  useEffect(() => {
    if (!fresh) return;
    const timer = setTimeout(() => {
      titleRef.current?.focus();
    }, 0);
    return () => {
      clearTimeout(timer);
    };
  }, [fresh]);
  return (
    <div className="flex flex-1 flex-col gap-4 pb-4">
      <div className="mx-auto mb-6 flex w-full max-w-3xl items-start gap-2">
        <label htmlFor={`title-${lesson.id}`} className="sr-only">
          {KIND_NAMES[lesson.kind]} title
        </label>
        <input
          id={`title-${lesson.id}`}
          ref={titleRef}
          value={lesson.title}
          placeholder={`${KIND_NAMES[lesson.kind]} title`}
          className="min-w-0 flex-1 bg-transparent font-display text-3xl font-semibold outline-none placeholder:text-muted-foreground/60 sm:text-4xl"
          onChange={(event) => {
            onChange({ ...lesson, title: event.target.value });
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              // Enter goes on to the page, as it would in a document.
              const page = document.querySelector<HTMLElement>(
                "[contenteditable=true], #lesson-page input",
              );
              page?.focus();
            }
          }}
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`More for this ${noun}`}
            >
              <DotsThree weight="bold" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem className="text-destructive" onSelect={onRemove}>
              <Trash weight={ICON_WEIGHT} aria-hidden />
              Delete this {noun}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {lesson.kind === "ASSIGNMENT" || lesson.kind === "SURVEY" ? (
        <p className="mx-auto w-full max-w-3xl text-sm text-muted-foreground">
          Prototype: {lesson.kind === "SURVEY" ? "a survey's questions" : "an assignment's hand-in rules"}{" "}
          move onto this page in phase 3. Write its {lesson.kind === "SURVEY" ? "introduction" : "brief"} here.
        </p>
      ) : null}

      <div id="lesson-page" className="flex flex-1 flex-col">
        {lesson.kind === "QUIZ" ? (
          <QuizPage lesson={lesson} onChange={onChange} />
        ) : (
          <BlockPage
            content={lesson.page}
            onChange={(page) => {
              onChange({ ...lesson, page });
            }}
            toolbarClassName="sticky bottom-3 z-20 mt-auto"
          />
        )}
      </div>
    </div>
  );
}

function QuizPage({
  lesson,
  onChange,
}: {
  lesson: ProtoLesson;
  onChange: (next: ProtoLesson) => void;
}) {
  const [arrived, setArrived] = useState<string | null>(null);
  const questions = lesson.questions;

  function setQuestions(next: Question[]) {
    onChange({ ...lesson, questions: next });
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6">
      {questions.length === 0 ? (
        <p className="rounded-card border border-dashed border-border p-6 text-center text-muted-foreground">
          Pick a kind of question below to add the first one.
        </p>
      ) : (
        <ol className="flex flex-col gap-6" aria-label="Questions">
          {questions.map((question, index) => {
            const prompt = starterField(question.prompt, "Ask a question");
            return (
              <li
                key={question.id}
                aria-label={`Question ${String(index + 1)}`}
                className="space-y-3 border-b border-border pb-6 last:border-b-0"
              >
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <ListNumbers size={16} weight={ICON_WEIGHT} aria-hidden />
                  Question {index + 1} · {QUESTION_LABELS[question.type]}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Delete question ${String(index + 1)}`}
                    className="ml-auto text-destructive hover:text-destructive"
                    onClick={() => {
                      setQuestions(questions.filter((item) => item.id !== question.id));
                    }}
                  >
                    <Trash weight={ICON_WEIGHT} />
                  </Button>
                </div>
                <Label htmlFor={`q-${question.id}`} className="sr-only">
                  Question {index + 1}
                </Label>
                <Textarea
                  id={`q-${question.id}`}
                  // eslint-disable-next-line jsx-a11y/no-autofocus -- a question just added starts at its prompt.
                  autoFocus={arrived === question.id}
                  rows={2}
                  value={prompt.value}
                  placeholder={prompt.placeholder}
                  className="text-lg"
                  onChange={(event) => {
                    setQuestions(
                      questions.map((item) =>
                        item.id === question.id
                          ? { ...item, prompt: event.target.value || "New question" }
                          : item,
                      ),
                    );
                  }}
                />
                <AnswerFields
                  question={question}
                  onChange={(next) => {
                    setQuestions(questions.map((item) => (item.id === next.id ? next : item)));
                  }}
                />
              </li>
            );
          })}
        </ol>
      )}

      <BlockToolbar
        label="Add a question"
        slashHint={false}
        items={QUESTION_TYPES.map((type) => ({
          id: type,
          label: QUESTION_LABELS[type],
          icon: QUESTION_ICON[type],
          hint: QUESTION_HINT[type],
        }))}
        onPick={(type) => {
          const question = blankQuestion(type, questions.length);
          setQuestions([...questions, question]);
          setArrived(question.id);
        }}
        className="sticky bottom-3 z-20 mx-auto mt-auto w-fit max-w-full"
      />
    </div>
  );
}

/** The lesson as learners get it, in the real player's page, recording nothing. */
function LessonPreview({ lesson }: { lesson: ProtoLesson }) {
  const [part, setPart] = useState(0);
  if (lesson.kind === "QUIZ") {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <p className="text-sm text-muted-foreground">Preview</p>
        <h1 className="font-display text-3xl">{lessonName(lesson)}</h1>
        <p className="pt-4 text-muted-foreground">
          {lesson.questions.length} question{lesson.questions.length === 1 ? "" : "s"}. The
          quiz plays in the learner&rsquo;s quiz screen, unchanged by this redesign.
        </p>
      </div>
    );
  }
  const parts = partsOf(lesson.page.blocks);
  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-8">
      <p className="pb-2 text-sm text-muted-foreground">
        Preview: what learners see. Nothing is recorded.
        {parts.length > 1 ? ` Screen ${String(part + 1)} of ${String(parts.length)}.` : ""}
      </p>
      <UnitPage
        content={lesson.page}
        parts={parts}
        part={part}
        title={lessonName(lesson)}
        lessonLabel="Preview"
        estimatedMinutes={5}
        completionCriteria={{ kind: "REACHED_END" }}
        blockPositions={{}}
        blockWatched={{}}
        seekTo={null}
        alreadyComplete={false}
        preview
        onPosition={() => undefined}
        onComplete={() => undefined}
        onGoToPart={setPart}
      />
      {parts.length > 1 ? (
        <div className="flex justify-between pt-6">
          <Button
            type="button"
            variant="outline"
            disabled={part === 0}
            onClick={() => {
              setPart(part - 1);
            }}
          >
            Back
          </Button>
          <Button
            type="button"
            disabled={part >= parts.length - 1}
            onClick={() => {
              setPart(part + 1);
            }}
          >
            Continue
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/* ---------------------------------------------------------------- options */

function OptionsSheet({
  open,
  onOpenChange,
  course,
  onCourse,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  course: ProtoCourse;
  onCourse: (next: ProtoCourse) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Course options</SheetTitle>
          <SheetDescription>
            Everything here has a sensible default; a first course never needs it. The
            full drawer (Info, Who sees it, Completion, Certificate) is phase 2.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4">
          <div>
            <Label htmlFor="opt-title">Title</Label>
            <Input
              id="opt-title"
              value={course.title}
              className="mt-2"
              onChange={(event) => {
                onCourse({ ...course, title: event.target.value });
              }}
            />
          </div>
          <div>
            <Label htmlFor="opt-summary">Summary</Label>
            <Textarea
              id="opt-summary"
              value={course.summary}
              rows={3}
              className="mt-2"
              placeholder="One or two sentences learners read in the catalog."
              onChange={(event) => {
                onCourse({ ...course, summary: event.target.value });
              }}
            />
          </div>
          <p className="text-sm text-muted-foreground">
            Learners finish when they reach the end of every lesson
            {course.modules.some((module) =>
              module.lessons.some((lesson) => lesson.kind === "QUIZ"),
            )
              ? " and pass every quiz"
              : ""}
            .
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- publish */

function PublishDialog({
  open,
  onOpenChange,
  course,
  onCourse,
  onOpenLesson,
  onPublished,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  course: ProtoCourse;
  onCourse: (next: ProtoCourse) => void;
  onOpenLesson: (id: string) => void;
  onPublished: (message: string) => void;
}) {
  const [who, setWho] = useState<"assigned" | "catalog">("assigned");
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [due, setDue] = useState(() => {
    const date = new Date();
    date.setDate(date.getDate() + 30);
    return date.toISOString().slice(0, 10);
  });
  const problems = publishProblems(course);
  const noSummary = course.summary.trim() === "";
  const blocked = problems.length > 0 || noSummary;
  const people = PROTO_GROUPS.filter((group) => picked.includes(group.id)).reduce(
    (sum, group) => sum + group.people,
    0,
  );
  const shown = PROTO_GROUPS.filter((group) =>
    group.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const live = course.status === "PUBLISHED";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{live ? "Assign people" : `Publish “${course.title}”`}</DialogTitle>
          <DialogDescription>
            {live
              ? "Pick who should take it, and when by."
              : "Check it is ready, then choose who can take it."}
          </DialogDescription>
        </DialogHeader>

        {live ? null : (
          <section aria-labelledby="pub-ready" className="space-y-2">
            <h3 id="pub-ready" className="text-sm font-semibold">
              Ready to publish?
            </h3>
            <ul className="space-y-2">
              {problems.map((problem) => (
                <li key={problem.id} className="flex items-start gap-2 text-sm">
                  <Warning
                    weight="fill"
                    aria-hidden
                    className="mt-0.5 shrink-0 text-warning-foreground"
                  />
                  <span className="flex-1">{problem.text}</span>
                  {problem.lessonId ? (
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0"
                      onClick={() => {
                        if (problem.lessonId) onOpenLesson(problem.lessonId);
                      }}
                    >
                      Fix it
                    </Button>
                  ) : null}
                </li>
              ))}
              <li className="space-y-2 text-sm">
                <span className="flex items-start gap-2">
                  {noSummary ? (
                    <Warning
                      weight="fill"
                      aria-hidden
                      className="mt-0.5 shrink-0 text-warning-foreground"
                    />
                  ) : (
                    <CheckCircle
                      weight="fill"
                      aria-hidden
                      className="mt-0.5 shrink-0 text-primary-strong"
                    />
                  )}
                  <Label htmlFor="pub-summary">
                    {noSummary ? "Add a summary for the catalog" : "Summary for the catalog"}
                  </Label>
                </span>
                <Textarea
                  id="pub-summary"
                  rows={2}
                  value={course.summary}
                  placeholder="One or two sentences: what it is and who it is for."
                  onChange={(event) => {
                    onCourse({ ...course, summary: event.target.value });
                  }}
                />
              </li>
              {problems.length === 0 ? (
                <li className="flex items-center gap-2 text-sm">
                  <CheckCircle weight="fill" aria-hidden className="text-primary-strong" />
                  Every lesson has a title and something in it.
                </li>
              ) : null}
            </ul>
          </section>
        )}

        <section aria-labelledby="pub-who" className="space-y-3">
          <h3 id="pub-who" className="text-sm font-semibold">
            Who can take it
          </h3>
          {live ? null : (
            <SegmentedControl
              label="Who can take it"
              value={who}
              onValueChange={setWho}
              options={[
                { value: "assigned", label: "People I assign" },
                { value: "catalog", label: "Anyone, from the catalog" },
              ]}
            />
          )}
          <div className="space-y-2">
            <Label htmlFor="pub-search">
              Assign it now <span className="font-normal text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="pub-search"
              value={search}
              placeholder="Search for a group or a person"
              onChange={(event) => {
                setSearch(event.target.value);
              }}
            />
            <ul className="max-h-40 space-y-1 overflow-y-auto">
              {shown.map((group) => {
                const checked = picked.includes(group.id);
                return (
                  <li key={group.id}>
                    <label className="flex cursor-pointer items-center gap-2 rounded-control px-2 py-1.5 text-sm hover:bg-muted">
                      <input
                        type="checkbox"
                        checked={checked}
                        className="size-4 accent-[var(--color-primary)]"
                        onChange={() => {
                          setPicked(
                            checked
                              ? picked.filter((id) => id !== group.id)
                              : [...picked, group.id],
                          );
                        }}
                      />
                      <span className="flex-1">{group.name}</span>
                      <span className="text-muted-foreground">{group.people} people</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
          {picked.length > 0 ? (
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <Label htmlFor="pub-due">Due</Label>
                <Input
                  id="pub-due"
                  type="date"
                  value={due}
                  className="mt-2 w-44"
                  onChange={(event) => {
                    setDue(event.target.value);
                  }}
                />
              </div>
              <p className="pb-2 text-sm text-muted-foreground">
                {people} {people === 1 ? "person gets" : "people get"} an email saying it is
                theirs to do.
              </p>
            </div>
          ) : null}
        </section>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={live ? picked.length === 0 : blocked}
            onClick={() => {
              onCourse({ ...course, status: "PUBLISHED" });
              onOpenChange(false);
              onPublished(
                live
                  ? `Assigned to ${String(people)} more people.`
                  : picked.length > 0
                    ? `Published, and assigned to ${String(people)} people.`
                    : who === "catalog"
                      ? "Published. Anyone can find it in the catalog."
                      : "Published. Nobody is assigned yet.",
              );
              setPicked([]);
            }}
          >
            {live ? "Assign" : picked.length > 0 ? "Publish and assign" : "Publish"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
