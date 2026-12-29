"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowCounterClockwise,
  CaretLeft,
  CaretRight,
  Certificate as CertificateIcon,
  CheckCircle,
  Clock,
  Compass,
  DotsThreeOutline,
  GraduationCap,
  House,
  ListBullets,
  Medal,
  NotePencil,
  Path,
  PlayCircle,
  Sparkle,
  X,
  XCircle,
} from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";
import { Celebration } from "@corelearn/ui/components/celebration";
import { CourseCard } from "@corelearn/ui/components/course-card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@corelearn/ui/components/dialog";
import { DueBadge } from "@corelearn/ui/components/due-badge";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { GoalRing } from "@corelearn/ui/components/goal-ring";
import {
  AllCaughtUpIllustration,
  CourseCompleteIllustration,
} from "@corelearn/ui/components/illustrations";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { PointsPill } from "@corelearn/ui/components/points-pill";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@corelearn/ui/components/sheet";
import { StreakChip } from "@corelearn/ui/components/streak-chip";
import { WeeklyStreak } from "@corelearn/ui/components/weekly-streak";
import { formatDuration } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import {
  FIRE_SAFETY_ID,
  FIRE_SAFETY_MODULES,
  INITIAL_ITEMS,
  KIND_LABELS,
  NOW,
  QUIZ,
  QUIZ_ATTEMPTS,
  QUIZ_PASS_PERCENT,
  expiresSoon,
  itemsForTab,
  markFinished,
  nextActionOf,
  scoreOf,
  type HomeTab,
  type TodoItem,
} from "@/features/dev/learner-prototype/prototype-state";

/**
 * The learner L1 redesign, to try before it is built (COR-92, step 1; plan
 * COR-5 revision 2, §4 screens 1, 3 and 6). Everything is held in the
 * browser: nothing is saved, nothing is sent.
 *
 * What it shows:
 * - Home leads with one To do list, most urgent first, with tabs; This week
 *   and the streak move to the right column (below To do on a phone).
 * - Certificates are in the main navigation (Q7).
 * - Resume opens the lesson itself (Q3).
 * - A lesson counts when Next is pressed on it (Q2), not on opening.
 * - The end of a module is a band on the next lesson, not a screen.
 * - The quiz owns the footer; a failed quiz makes Retry the main button.
 * - The finish dialog's second button is the next thing on To do.
 */

type View =
  | { name: "home" }
  | { name: "learning" }
  | { name: "certificates" }
  | { name: "elsewhere"; label: string }
  | { name: "player" };

const ORG_NAME = "Northwind Freight";

/* ----------------------------------------------------------------- shell */

type NavEntry = { view: View["name"]; label: string; icon: PhosphorIcon };

const DESKTOP_NAV: readonly NavEntry[] = [
  { view: "home", label: "Home", icon: House },
  { view: "learning", label: "My learning", icon: GraduationCap },
  { view: "elsewhere", label: "Catalog", icon: Compass },
  { view: "elsewhere", label: "Paths", icon: Path },
  { view: "certificates", label: "Certificates", icon: CertificateIcon },
];

/**
 * Four tabs at most on a phone (lib/navigation): Paths and Certificates go
 * behind More, which is where plan §4 screen 6 puts Certificates.
 */
const PHONE_NAV: readonly NavEntry[] = [
  { view: "home", label: "Home", icon: House },
  { view: "learning", label: "My learning", icon: GraduationCap },
  { view: "elsewhere", label: "Catalog", icon: Compass },
];

function isCurrent(entry: NavEntry, view: View) {
  if (entry.view !== view.name) return false;
  return view.name !== "elsewhere" || view.label === entry.label;
}

function Shell({
  view,
  onNavigate,
  children,
}: {
  view: View;
  onNavigate: (view: View) => void;
  children: ReactNode;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const go = (entry: NavEntry) => {
    onNavigate(
      entry.view === "elsewhere"
        ? { name: "elsewhere", label: entry.label }
        : { name: entry.view },
    );
  };
  const moreCurrent =
    view.name === "certificates" || (view.name === "elsewhere" && view.label === "Paths");

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => {
              onNavigate({ name: "home" });
            }}
            className="rounded-control font-display text-lg font-semibold"
          >
            {ORG_NAME}
          </button>
          <nav aria-label="Main" className="hidden md:block">
            <ul className="flex items-center gap-1">
              {DESKTOP_NAV.map((entry) => {
                const active = isCurrent(entry, view);
                return (
                  <li key={entry.label}>
                    <button
                      type="button"
                      aria-current={active ? "page" : undefined}
                      onClick={() => {
                        go(entry);
                      }}
                      className={cn(
                        "inline-flex h-9 items-center rounded-control px-3 text-sm font-medium transition-colors duration-150",
                        active
                          ? "bg-primary-soft text-primary-soft-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      {entry.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <StreakChip size="sm" weeks={6} freezeAvailable />
            <span
              aria-hidden
              className="flex size-9 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary-soft-foreground"
            >
              AR
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-24 sm:px-6 md:pb-10 lg:px-8">
        {children}
      </main>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 backdrop-blur md:hidden"
      >
        <ul className="flex items-stretch">
          {[...PHONE_NAV, null].map((entry) => {
            const active = entry ? isCurrent(entry, view) : moreCurrent;
            const Icon = entry?.icon ?? DotsThreeOutline;
            return (
              <li key={entry?.label ?? "more"} className="flex-1">
                <button
                  type="button"
                  aria-current={active ? "page" : undefined}
                  aria-haspopup={entry ? undefined : "dialog"}
                  onClick={() => {
                    if (entry) go(entry);
                    else setMoreOpen(true);
                  }}
                  className={cn(
                    "flex h-16 w-full flex-col items-center justify-center gap-1 text-xs font-medium transition-colors duration-150",
                    active ? "text-primary-strong" : "text-muted-foreground",
                  )}
                >
                  <Icon size={22} weight={active ? "fill" : ICON_WEIGHT} aria-hidden />
                  {entry?.label ?? "More"}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="pb-6">
          <SheetHeader>
            <SheetTitle>More</SheetTitle>
            <SheetDescription className="sr-only">
              The rest of the learner pages.
            </SheetDescription>
          </SheetHeader>
          <ul className="px-2">
            {(
              [
                { view: "elsewhere", label: "Paths", icon: Path },
                { view: "certificates", label: "Certificates", icon: CertificateIcon },
              ] satisfies NavEntry[]
            ).map((entry) => (
              <li key={entry.label}>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    go(entry);
                  }}
                  className="flex min-h-12 w-full items-center gap-3 rounded-control px-3 text-left font-medium hover:bg-muted"
                >
                  <entry.icon size={22} weight={ICON_WEIGHT} aria-hidden />
                  {entry.label}
                </button>
              </li>
            ))}
          </ul>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/* ------------------------------------------------------------------ home */

const TAB_LABELS: Record<HomeTab, string> = {
  TODO: "To do",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  EXPIRED: "Expired",
};

const STREAK_HISTORY = [
  { label: "17 Nov", state: "met" },
  { label: "24 Nov", state: "met" },
  { label: "1 Dec", state: "frozen" },
  { label: "8 Dec", state: "met" },
  { label: "15 Dec", state: "met" },
  { label: "22 Dec", state: "met" },
  { label: "29 Dec", state: "current" },
] as const;

function kindLine(item: TodoItem) {
  return `${KIND_LABELS[item.kind]} · ${item.category}`;
}

function rowStatus(item: TodoItem): ReactNode {
  if (expiresSoon(item) && item.certificateExpiresAt) {
    const days = Math.round(
      (item.certificateExpiresAt.getTime() - NOW.getTime()) / 86_400_000,
    );
    return (
      <span className="text-warning-foreground">Certificate expires in {days} days</span>
    );
  }
  if (item.state === "EXPIRED" && item.certificateExpiresAt) {
    return (
      <span className="text-muted-foreground">
        Certificate expired{" "}
        {item.certificateExpiresAt.toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
        })}
      </span>
    );
  }
  return null;
}

function ActionButton({
  item,
  size,
  onOpen,
}: {
  item: TodoItem;
  size: "sm" | "lg";
  onOpen: (item: TodoItem) => void;
}) {
  const label = nextActionOf(item);
  return (
    <Button
      size={size}
      variant={size === "lg" ? "default" : "outline"}
      onClick={() => {
        onOpen(item);
      }}
      aria-label={`${label}: ${item.title}`}
    >
      {size === "lg" ? <PlayCircle weight={ICON_WEIGHT} aria-hidden /> : null}
      {label}
    </Button>
  );
}

function TodoList({
  items,
  tab,
  onOpen,
}: {
  items: readonly TodoItem[];
  tab: HomeTab;
  onOpen: (item: TodoItem) => void;
}) {
  const list = itemsForTab(tab, items);
  if (list.length === 0) {
    return (
      <div className="rounded-hero border border-border bg-card">
        <EmptyState
          illustration={<AllCaughtUpIllustration size={88} />}
          title={
            tab === "TODO"
              ? "Nothing to do right now"
              : `Nothing ${TAB_LABELS[tab].toLowerCase()}`
          }
          body={
            tab === "TODO"
              ? "Everything assigned to you is finished. Browse the catalog if you want something new."
              : undefined
          }
        />
      </div>
    );
  }

  // The first row of To do is the large one: the most urgent course, not the
  // one with the least time left (plan P1).
  const [first, ...rest] = list;
  const showHero = tab === "TODO" && first !== undefined;

  return (
    <div className="space-y-2">
      {showHero ? (
        <CourseCard
          variant="hero"
          now={NOW}
          course={{
            title: first.title,
            category: kindLine(first),
            progressPercent: first.progressPercent,
            minutesRemaining: first.minutesRemaining,
            due: first.dueAt,
            ...(first.nextUnitTitle ? { nextUnitTitle: first.nextUnitTitle } : {}),
          }}
          action={<ActionButton item={first} size="lg" onOpen={onOpen} />}
        />
      ) : null}
      <ul className={cn("space-y-2", showHero && "pt-2")}>
        {(showHero ? rest : list).map((item) => (
          <li key={item.id}>
            <CourseCard
              variant="row"
              now={NOW}
              course={{
                title: item.title,
                category: kindLine(item),
                progressPercent: item.progressPercent,
                minutesRemaining: item.minutesRemaining,
                due: item.dueAt,
                completed: item.state === "COMPLETED" && !expiresSoon(item),
              }}
              action={
                <div className="flex flex-col items-end gap-1">
                  <ActionButton item={item} size="sm" onOpen={onOpen} />
                  <span className="text-xs">{rowStatus(item)}</span>
                </div>
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function HomeView({
  items,
  onOpen,
}: {
  items: readonly TodoItem[];
  onOpen: (item: TodoItem) => void;
}) {
  const [tab, setTab] = useState<HomeTab>("TODO");
  const options = (Object.keys(TAB_LABELS) as HomeTab[]).map((value) => ({
    value,
    label: TAB_LABELS[value],
    count: itemsForTab(value, items).length,
  }));

  return (
    <div className="grid gap-6 pb-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section aria-labelledby="todo-heading">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4">
          <h1 id="todo-heading" className="font-display text-3xl">
            To do
          </h1>
          <SegmentedControl
            label="Show"
            size="sm"
            options={options}
            value={tab}
            onValueChange={setTab}
          />
        </div>
        <TodoList items={items} tab={tab} onOpen={onOpen} />
      </section>

      {/* After To do in the page, so a phone shows what's due first. */}
      <aside
        aria-labelledby="week-heading"
        className="self-start rounded-card border border-border bg-card p-6 lg:mt-14"
      >
        <h2 id="week-heading" className="pb-5 font-display text-xl">
          This week
        </h2>
        <GoalRing minutesDone={45} minutesGoal={60} />
        <div className="mt-6 border-t border-border pt-5">
          <div className="flex items-center justify-between gap-3 pb-4">
            <p className="text-sm font-medium">Streak</p>
            <StreakChip size="sm" weeks={6} freezeAvailable />
          </div>
          <WeeklyStreak weeks={STREAK_HISTORY} />
        </div>
      </aside>
    </div>
  );
}

/* ----------------------------------------------------------- my learning */

type LearningTab = "IN_PROGRESS" | "NOT_STARTED" | "COMPLETED" | "EXPIRED";

function LearningView({
  items,
  onOpen,
}: {
  items: readonly TodoItem[];
  onOpen: (item: TodoItem) => void;
}) {
  const [tab, setTab] = useState<LearningTab>("IN_PROGRESS");
  const labels: Record<LearningTab, string> = {
    IN_PROGRESS: "In progress",
    NOT_STARTED: "Not started",
    COMPLETED: "Completed",
    EXPIRED: "Expired",
  };
  const list = items.filter((item) => item.state === tab);
  return (
    <div className="space-y-6">
      <PageHeader title="My learning" description="Everything you're enrolled in." />
      <SegmentedControl
        label="Show"
        options={(Object.keys(labels) as LearningTab[]).map((value) => ({
          value,
          label: labels[value],
          count: items.filter((item) => item.state === value).length,
        }))}
        value={tab}
        onValueChange={setTab}
      />
      <ul className="space-y-2">
        {list.map((item) => (
          <li key={item.id}>
            <CourseCard
              variant="row"
              now={NOW}
              course={{
                title: item.title,
                category: kindLine(item),
                progressPercent: item.progressPercent,
                minutesRemaining: item.minutesRemaining,
                due: item.dueAt,
                completed: item.state === "COMPLETED",
              }}
              action={
                <div className="flex flex-col items-end gap-1">
                  <ActionButton item={item} size="sm" onOpen={onOpen} />
                  <span className="text-xs">{rowStatus(item)}</span>
                </div>
              }
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function CertificatesView({ items }: { items: readonly TodoItem[] }) {
  const earned = items.filter(
    (item) => item.certificateExpiresAt !== null && item.progressPercent === 100,
  );
  return (
    <div className="space-y-6">
      <PageHeader
        title="Certificates"
        description="Your proof of training, now one click from anywhere."
      />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {earned.map((item) => (
          <li key={item.id} className="rounded-card border border-border bg-card p-5">
            <CertificateIcon
              size={28}
              weight={ICON_WEIGHT}
              className="text-primary-strong"
              aria-hidden
            />
            <p className="pt-3 font-display text-lg">{item.title}</p>
            <p className="pt-1 text-sm">
              {rowStatus(item) ?? (
                <span className="text-muted-foreground">
                  Valid until{" "}
                  {item.certificateExpiresAt?.toLocaleDateString("en-GB", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              )}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- player */

type Step =
  | { kind: "lesson"; index: number }
  | { kind: "question"; position: number; checked: boolean }
  | { kind: "results" };

const LESSONS = FIRE_SAFETY_MODULES.flatMap((module, moduleIndex) =>
  module.lessons.map((lesson) => ({ ...lesson, moduleIndex })),
);
const QUIZ_INDEX = LESSONS.findIndex((lesson) => lesson.body === null);

function ModuleBar({ done, current }: { done: ReadonlySet<string>; current: number }) {
  return (
    <div className="flex gap-1" aria-hidden>
      {FIRE_SAFETY_MODULES.map((module, index) => {
        const finished = module.lessons.filter((lesson) => done.has(lesson.id)).length;
        const percent = Math.round((finished / module.lessons.length) * 100);
        return (
          <div
            key={module.id}
            style={{ flex: `${String(module.lessons.length)} 1 0` }}
            className={cn(
              "h-1.5 overflow-hidden rounded-full",
              index === current ? "bg-input/50" : "bg-muted",
            )}
          >
            <div className="h-1.5 bg-primary" style={{ width: `${String(percent)}%` }} />
          </div>
        );
      })}
    </div>
  );
}

function Footer({
  left,
  status,
  right,
}: {
  left: ReactNode;
  status: ReactNode;
  right: ReactNode;
}) {
  return (
    <footer className="sticky bottom-0 z-20 border-t border-border bg-background/95 backdrop-blur">
      <div className="mx-auto flex max-w-300 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-3 sm:min-h-19 sm:flex-nowrap sm:px-6">
        {left}
        <div
          id="lesson-status"
          role="status"
          className="order-first flex basis-full flex-col items-center gap-1.5 text-center text-sm text-pretty sm:order-none sm:basis-auto"
        >
          {status}
        </div>
        {right}
      </div>
    </footer>
  );
}

function StatusText({
  tone,
  children,
}: {
  tone: "plain" | "done" | "warn";
  children: ReactNode;
}) {
  return (
    <p
      className={cn(
        "flex items-center justify-center gap-2",
        tone === "plain" && "text-muted-foreground",
        tone === "done" && "font-semibold text-primary-strong",
        tone === "warn" && "text-warning-foreground",
      )}
    >
      {tone === "done" ? (
        <CheckCircle size={16} weight="fill" aria-hidden className="shrink-0" />
      ) : null}
      {children}
    </p>
  );
}

function PlayerView({
  onExit,
  onFinished,
  nextTodo,
  onOpenNext,
}: {
  onExit: () => void;
  onFinished: () => void;
  nextTodo: TodoItem | null;
  onOpenNext: () => void;
}) {
  // Resume opens the lesson after the last one done (Q3): lesson 2.
  const [done, setDone] = useState<ReadonlySet<string>>(() => new Set(["raise"]));
  const [step, setStep] = useState<Step>({ kind: "lesson", index: 1 });
  const [band, setBand] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [round, setRound] = useState<readonly string[]>(
    QUIZ.map((question) => question.id),
  );
  const [attemptsUsed, setAttemptsUsed] = useState(0);
  const [finishOpen, setFinishOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  const lessonIndex = step.kind === "lesson" ? step.index : QUIZ_INDEX;
  const lesson = LESSONS[lessonIndex] ?? LESSONS[0]!;
  const currentModule =
    FIRE_SAFETY_MODULES[lesson.moduleIndex] ?? FIRE_SAFETY_MODULES[0]!;

  useEffect(() => {
    headingRef.current?.focus();
  }, [step.kind, lessonIndex]);

  const goToLesson = (index: number) => {
    const from = LESSONS[lessonIndex];
    const to = LESSONS[index];
    // Moving forward into a new module: say the last one is done, on this
    // page, instead of a screen of its own (plan P8).
    setBand(
      from && to && index > lessonIndex && to.moduleIndex > from.moduleIndex
        ? from.moduleIndex
        : null,
    );
    setStep({ kind: "lesson", index });
  };

  /** Next on a lesson's last screen is what finishes it (Q2). */
  const finishAndGoOn = () => {
    setDone((previous) => new Set(previous).add(lesson.id));
    goToLesson(lessonIndex + 1);
  };

  const score = scoreOf(answers);
  const passed = score >= QUIZ_PASS_PERCENT;
  const attemptsLeft = QUIZ_ATTEMPTS - attemptsUsed;
  const missed = QUIZ.filter((question) => answers[question.id] !== question.correct);

  const startRound = (ids: readonly string[]) => {
    setRound(ids);
    setAnswers((previous) => {
      const next = { ...previous };
      for (const id of ids) delete next[id];
      return next;
    });
    setStep({ kind: "question", position: 0, checked: false });
  };

  const submit = () => {
    setAttemptsUsed((used) => used + 1);
    if (scoreOf(answers) >= QUIZ_PASS_PERCENT) {
      setDone((previous) => new Set(previous).add(lesson.id));
    }
    setStep({ kind: "results" });
  };

  const totalDone = done.size;
  const percent = Math.round((totalDone / LESSONS.length) * 100);

  let body: ReactNode;
  let footer: ReactNode;

  if (step.kind === "lesson" && lesson.body !== null) {
    const isDone = done.has(lesson.id);
    const isLast = lessonIndex === LESSONS.length - 1;
    body = (
      <article className="mx-auto w-full max-w-reading px-4 py-8 sm:px-6">
        <p className="pb-2 text-sm text-muted-foreground">
          Lesson {lessonIndex + 1} · {lesson.minutes} min
        </p>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-[clamp(1.5rem,3vw,1.875rem)] leading-tight font-semibold tracking-[-0.01em] text-balance outline-none"
        >
          {lesson.title}
        </h1>
        <div className="space-y-4 pt-5 text-base leading-relaxed text-pretty">
          {lesson.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </div>
      </article>
    );
    footer = (
      <Footer
        left={
          <Button
            variant="outline"
            size="lg"
            className="px-4"
            aria-label="Previous lesson"
            disabled={lessonIndex === 0}
            onClick={() => {
              goToLesson(lessonIndex - 1);
            }}
          >
            <CaretLeft weight="bold" />
            Previous
          </Button>
        }
        status={
          isDone ? (
            <StatusText tone="done">Lesson complete</StatusText>
          ) : (
            // Not a timer (DECISIONS 273): the learner presses Next anyway.
            <StatusText tone="plain">Next finishes this lesson</StatusText>
          )
        }
        right={
          <Button
            size="lg"
            className="px-5 font-bold"
            onClick={finishAndGoOn}
            disabled={isLast}
          >
            Next lesson
            <CaretRight weight="bold" />
          </Button>
        }
      />
    );
  } else if (step.kind === "lesson") {
    // The quiz's own start screen.
    body = (
      <article className="mx-auto w-full max-w-reading px-4 py-8 sm:px-6">
        <p className="pb-2 text-sm text-muted-foreground">
          Lesson {lessonIndex + 1} · Quiz · {QUIZ.length} questions
        </p>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-[clamp(1.5rem,3vw,1.875rem)] leading-tight font-semibold text-balance outline-none"
        >
          {lesson.title}
        </h1>
        <ul className="mt-5 space-y-2 rounded-card border border-border bg-card p-5 text-sm">
          <li>You need {QUIZ_PASS_PERCENT}% to pass.</li>
          <li>You have {attemptsLeft} attempts.</li>
          <li>You see whether each answer is right as you go.</li>
        </ul>
      </article>
    );
    footer = (
      <Footer
        left={
          <Button
            variant="outline"
            size="lg"
            className="px-4"
            aria-label="Previous lesson"
            onClick={() => {
              goToLesson(lessonIndex - 1);
            }}
          >
            <CaretLeft weight="bold" />
            Previous
          </Button>
        }
        status={
          <StatusText tone="plain">
            Pass the quiz ({QUIZ_PASS_PERCENT}%) to finish this course
          </StatusText>
        }
        right={
          <Button
            size="lg"
            className="px-5 font-bold"
            onClick={() => {
              startRound(QUIZ.map((question) => question.id));
            }}
          >
            Start the quiz
            <CaretRight weight="bold" />
          </Button>
        }
      />
    );
  } else if (step.kind === "question") {
    const id = round[step.position] ?? round[0]!;
    const question = QUIZ.find((entry) => entry.id === id) ?? QUIZ[0]!;
    const chosen = answers[question.id];
    const isLastQuestion = step.position === round.length - 1;
    const correct = chosen === question.correct;
    body = (
      <article className="mx-auto w-full max-w-reading px-4 py-8 sm:px-6">
        <p className="pb-2 text-sm text-muted-foreground">
          {lesson.title} · Question {step.position + 1} of {round.length}
        </p>
        <fieldset disabled={step.checked}>
          <legend>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="font-display text-xl leading-snug font-semibold text-balance outline-none"
            >
              {question.prompt}
            </h1>
          </legend>
          <div className="space-y-2 pt-5">
            {question.options.map((option, optionIndex) => {
              const selected = chosen === optionIndex;
              const reveal =
                step.checked && (selected || optionIndex === question.correct);
              return (
                <label
                  key={option}
                  className={cn(
                    "flex min-h-12 cursor-pointer items-center gap-3 rounded-card border px-4 py-3 transition-colors has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50",
                    selected
                      ? "border-primary bg-primary-soft"
                      : "border-border bg-card hover:bg-muted",
                    reveal && optionIndex === question.correct && "border-primary",
                    reveal && selected && !correct && "border-destructive bg-card",
                  )}
                >
                  <input
                    type="radio"
                    name={question.id}
                    className="size-4 accent-primary"
                    checked={selected}
                    onChange={() => {
                      setAnswers((previous) => ({
                        ...previous,
                        [question.id]: optionIndex,
                      }));
                    }}
                  />
                  <span className="flex-1">{option}</span>
                  {reveal && optionIndex === question.correct ? (
                    <CheckCircle
                      size={20}
                      weight="fill"
                      className="text-primary-strong"
                      aria-label="Correct answer"
                    />
                  ) : null}
                  {reveal && selected && !correct ? (
                    <XCircle
                      size={20}
                      weight="fill"
                      className="text-destructive"
                      aria-label="Your answer, incorrect"
                    />
                  ) : null}
                </label>
              );
            })}
          </div>
        </fieldset>
        {step.checked ? (
          <p
            role="status"
            className={cn(
              "mt-5 rounded-card p-4 text-sm text-pretty",
              correct ? "bg-primary-soft text-primary-soft-foreground" : "bg-muted",
            )}
          >
            <span className="font-semibold">{correct ? "Correct. " : "Not quite. "}</span>
            {question.explanation}
          </p>
        ) : null}
      </article>
    );
    // The quiz owns the footer: its own Back and Check or Next, and nothing
    // of the player's (plan P7). Leaving is the ✕ and Contents in the header.
    footer = (
      <Footer
        left={
          <Button
            variant="outline"
            size="lg"
            className="px-4"
            aria-label="Previous question"
            disabled={step.position === 0}
            onClick={() => {
              setStep({ kind: "question", position: step.position - 1, checked: true });
            }}
          >
            <CaretLeft weight="bold" />
            Back
          </Button>
        }
        status={
          <>
            <div aria-hidden className="flex gap-1.5">
              {round.map((entry, index) => (
                <span
                  key={entry}
                  className={cn(
                    "h-1.5 w-7 rounded-full",
                    index <= step.position ? "bg-primary" : "bg-border",
                  )}
                />
              ))}
            </div>
            <StatusText tone="plain">
              Question {step.position + 1} of {round.length}
            </StatusText>
          </>
        }
        right={
          !step.checked ? (
            <Button
              size="lg"
              className="px-5 font-bold"
              disabled={chosen === undefined}
              onClick={() => {
                setStep({ ...step, checked: true });
              }}
            >
              Check
            </Button>
          ) : isLastQuestion ? (
            <Button size="lg" className="px-5 font-bold" onClick={submit}>
              See my result
              <CaretRight weight="bold" />
            </Button>
          ) : (
            <Button
              size="lg"
              className="px-5 font-bold"
              onClick={() => {
                setStep({
                  kind: "question",
                  position: step.position + 1,
                  checked: false,
                });
              }}
            >
              Next question
              <CaretRight weight="bold" />
            </Button>
          )
        }
      />
    );
  } else {
    body = (
      <article className="mx-auto w-full max-w-reading px-4 py-8 sm:px-6">
        <p className="pb-2 text-sm text-muted-foreground">{lesson.title}</p>
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-3xl font-semibold text-balance outline-none"
        >
          {passed ? "You passed" : "Not this time"}
        </h1>
        <p className="pt-2 text-muted-foreground">
          You scored{" "}
          <span className="font-semibold text-foreground tabular-nums">{score}%</span>.{" "}
          {passed
            ? "This course is done."
            : `You need ${String(QUIZ_PASS_PERCENT)}% to pass.`}
        </p>
        <ul className="mt-6 space-y-4 border-t border-border pt-5">
          {QUIZ.map((question, index) => {
            const right = answers[question.id] === question.correct;
            return (
              <li key={question.id} className="flex gap-3">
                {right ? (
                  <CheckCircle
                    size={20}
                    weight="fill"
                    className="mt-0.5 shrink-0 text-primary-strong"
                    aria-hidden
                  />
                ) : (
                  <XCircle
                    size={20}
                    weight="fill"
                    className="mt-0.5 shrink-0 text-destructive"
                    aria-hidden
                  />
                )}
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">
                    Question {index + 1} ·{" "}
                    <span
                      className={cn(
                        "font-medium",
                        right ? "text-primary-strong" : "text-destructive",
                      )}
                    >
                      {right ? "Correct" : "Incorrect"}
                    </span>
                  </p>
                  <p className="font-medium text-pretty">{question.prompt}</p>
                </div>
              </li>
            );
          })}
        </ul>
        {!passed && attemptsLeft > 0 ? (
          <Button
            variant="link"
            className="mt-4 px-0"
            onClick={() => {
              startRound(QUIZ.map((question) => question.id));
            }}
          >
            <ArrowCounterClockwise weight={ICON_WEIGHT} aria-hidden />
            Take the whole quiz again
          </Button>
        ) : null}
      </article>
    );
    footer = passed ? (
      <Footer
        left={<span className="hidden sm:block sm:w-24" />}
        status={<StatusText tone="done">Quiz passed · {score}%</StatusText>}
        right={
          <Button
            size="lg"
            className="px-5 font-bold"
            onClick={() => {
              setFinishOpen(true);
              onFinished();
            }}
          >
            Finish the course
            <CaretRight weight="bold" />
          </Button>
        }
      />
    ) : (
      <Footer
        left={
          <Button variant="outline" size="lg" className="px-4" onClick={onExit}>
            Back to the course
          </Button>
        }
        status={
          <>
            <StatusText tone="warn">
              Pass the quiz ({QUIZ_PASS_PERCENT}%) to finish this course
            </StatusText>
            <p className="text-muted-foreground">
              {attemptsLeft === 1
                ? "1 attempt left"
                : `${String(attemptsLeft)} attempts left`}
            </p>
          </>
        }
        right={
          attemptsLeft > 0 ? (
            <Button
              size="lg"
              className="px-5 font-bold"
              onClick={() => {
                startRound(missed.map((question) => question.id));
              }}
            >
              <ArrowCounterClockwise weight="bold" aria-hidden />
              Retry the {missed.length === 1 ? "one" : String(missed.length)} I missed
            </Button>
          ) : (
            <span />
          )
        }
      />
    );
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 backdrop-blur">
        <div className="flex min-h-16 items-center gap-4 px-3 py-2 sm:px-6">
          <div className="flex min-w-0 flex-1 basis-0">
            <button
              type="button"
              aria-label="Course home"
              onClick={onExit}
              className="inline-flex min-h-11 items-center gap-2 rounded-control px-1 font-semibold hover:text-primary-strong focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <X size={20} weight="bold" aria-hidden className="shrink-0" />
              <span className="hidden truncate sm:inline">Course home</span>
            </button>
          </div>
          <div className="flex min-w-30 flex-[0_1_32.5rem] flex-col gap-1.5">
            <p className="truncate text-center text-[13px] text-muted-foreground">
              <span className="font-semibold text-foreground">
                Module {lesson.moduleIndex + 1} of {FIRE_SAFETY_MODULES.length}
              </span>
              {" · "}
              {currentModule.title}
            </p>
            <ModuleBar done={done} current={lesson.moduleIndex} />
          </div>
          <div className="flex min-w-0 flex-1 basis-0 items-center justify-end gap-1">
            <Button
              variant="ghost"
              aria-label="Contents"
              className="px-2.5 font-semibold sm:px-3"
            >
              <ListBullets weight={ICON_WEIGHT} />
              <span className="hidden sm:inline">Contents</span>
            </Button>
            <Button
              variant="ghost"
              aria-label="Notes"
              className="px-2.5 font-semibold sm:px-3"
            >
              <NotePencil weight={ICON_WEIGHT} />
              <span className="hidden sm:inline">Notes</span>
            </Button>
          </div>
        </div>
      </header>

      <main className="flex flex-1 flex-col">
        {band !== null && step.kind === "lesson" ? (
          <div
            role="status"
            className="border-b border-primary/20 bg-primary-soft text-primary-soft-foreground"
          >
            <p className="mx-auto flex max-w-reading items-center gap-2 px-4 py-2.5 text-sm sm:px-6">
              <CheckCircle size={18} weight="fill" aria-hidden className="shrink-0" />
              <span className="min-w-0 truncate">
                <span className="font-semibold">
                  Module {band + 1}, <em>{FIRE_SAFETY_MODULES[band]?.title}</em>, done
                </span>
                <span className="hidden sm:inline">
                  {" · "}
                  {band + 1} of {FIRE_SAFETY_MODULES.length} modules · {percent}% of the
                  course
                </span>
              </span>
            </p>
          </div>
        ) : null}
        {body}
      </main>

      {footer}

      <Dialog
        open={finishOpen}
        onOpenChange={(open) => {
          setFinishOpen(open);
          if (!open) onExit();
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <Celebration
            active={finishOpen}
            announcement="You finished Fire Safety Essentials."
            className="text-center"
          >
            <div className="flex flex-col items-center">
              <CourseCompleteIllustration size={96} />
              <DialogTitle className="pt-4 font-display text-2xl text-balance">
                You finished Fire Safety Essentials
              </DialogTitle>
              <DialogDescription className="pt-2 text-pretty">
                Every lesson is done. Here is what it came to.
              </DialogDescription>
              <dl className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3 pt-6">
                <div className="flex items-center gap-2">
                  <Clock
                    size={18}
                    weight={ICON_WEIGHT}
                    aria-hidden
                    className="text-muted-foreground"
                  />
                  <dt className="sr-only">Time spent</dt>
                  <dd className="font-medium">{formatDuration(26)}</dd>
                </div>
                <div className="flex items-center gap-2">
                  <dt className="sr-only">Points earned</dt>
                  <dd>
                    <PointsPill points={120} />
                  </dd>
                </div>
                <div className="flex items-center gap-2">
                  <Medal size={18} weight="fill" aria-hidden className="text-reward" />
                  <dt className="sr-only">Badge earned</dt>
                  <dd className="font-medium">Safety First</dd>
                </div>
              </dl>
              <div className="flex w-full flex-col gap-2 pt-7 sm:flex-row sm:flex-wrap sm:justify-center">
                <Button size="lg">
                  <CertificateIcon weight={ICON_WEIGHT} aria-hidden />
                  See your certificate
                </Button>
                {/* The next thing on To do, not a recommended course (plan §4, 6.1). */}
                {nextTodo ? (
                  <Button size="lg" variant="outline" onClick={onOpenNext}>
                    <Sparkle weight={ICON_WEIGHT} aria-hidden />
                    {nextActionOf(nextTodo)} {nextTodo.title}
                  </Button>
                ) : null}
                <Button variant="ghost" size="lg" onClick={onExit}>
                  Back to To do
                </Button>
              </div>
              {nextTodo?.dueAt ? (
                <p className="flex items-center gap-2 pt-4 text-sm text-muted-foreground">
                  Next on your list:
                  <DueBadge due={nextTodo.dueAt} now={NOW} />
                </p>
              ) : null}
            </div>
          </Celebration>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ------------------------------------------------------------------ root */

export function LearnerPrototype() {
  const [items, setItems] = useState<readonly TodoItem[]>(INITIAL_ITEMS);
  const [view, setView] = useState<View>({ name: "home" });
  const [note, setNote] = useState<string | null>(null);
  const [playerKey, setPlayerKey] = useState(0);

  const nextTodo = useMemo(
    () => itemsForTab("TODO", items).find((item) => item.id !== FIRE_SAFETY_ID) ?? null,
    [items],
  );

  const open = (item: TodoItem) => {
    if (item.id === FIRE_SAFETY_ID && item.state === "IN_PROGRESS") {
      setPlayerKey((key) => key + 1);
      setView({ name: "player" });
      return;
    }
    // Only Fire Safety is playable here; say what the build does instead.
    setNote(
      item.state === "IN_PROGRESS"
        ? `Resume opens "${item.nextUnitTitle ?? item.title}" in the player. Only Fire Safety Essentials is playable in this prototype.`
        : item.state === "NOT_STARTED"
          ? "Start opens the course home, as today: it comes first on a course you haven't started."
          : "Opens the course home, as today.",
    );
  };

  const reset = () => {
    setItems(INITIAL_ITEMS);
    setView({ name: "home" });
    setNote(null);
    setPlayerKey((key) => key + 1);
  };

  let content: ReactNode;
  if (view.name === "player") {
    return (
      <>
        <PlayerView
          key={playerKey}
          nextTodo={nextTodo}
          onExit={() => {
            setView({ name: "home" });
          }}
          onFinished={() => {
            setItems((previous) => markFinished(previous, FIRE_SAFETY_ID));
          }}
          onOpenNext={() => {
            setView({ name: "home" });
            if (nextTodo) open(nextTodo);
          }}
        />
        <PrototypeBadge onReset={reset} />
      </>
    );
  }
  if (view.name === "home") content = <HomeView items={items} onOpen={open} />;
  else if (view.name === "learning")
    content = <LearningView items={items} onOpen={open} />;
  else if (view.name === "certificates") content = <CertificatesView items={items} />;
  else
    content = (
      <EmptyState
        title={view.label}
        body="Unchanged in this phase, and not part of the prototype."
      />
    );

  return (
    <>
      <Shell
        view={view}
        onNavigate={(next) => {
          setNote(null);
          setView(next);
        }}
      >
        {note ? (
          <p
            role="status"
            className="mb-4 flex items-start justify-between gap-3 rounded-card bg-info-soft px-4 py-3 text-sm text-info-foreground"
          >
            {note}
            <button
              type="button"
              aria-label="Dismiss"
              className="shrink-0 rounded-control"
              onClick={() => {
                setNote(null);
              }}
            >
              <X size={16} weight="bold" aria-hidden />
            </button>
          </p>
        ) : null}
        {content}
      </Shell>
      <PrototypeBadge onReset={reset} />
    </>
  );
}

function PrototypeBadge({ onReset }: { onReset: () => void }) {
  return (
    <div className="fixed top-20 right-3 z-50 flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs text-muted-foreground shadow-raised">
      Prototype · nothing is saved
      <button
        type="button"
        onClick={onReset}
        className="font-semibold text-primary-strong hover:underline"
      >
        Reset
      </button>
    </div>
  );
}
