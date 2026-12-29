"use client";

import { AnimatePresence, motion, useInView } from "motion/react";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle,
  DotsSixVertical,
  DownloadSimple,
  UsersThree,
  WarningCircle,
} from "@phosphor-icons/react/dist/ssr";

import { AvatarGroup } from "@corelearn/ui/components/avatar-group";
import { BrandMark } from "@corelearn/ui/components/brand";
import { DueBadge } from "@corelearn/ui/components/due-badge";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { ProgressRing } from "@corelearn/ui/components/progress-ring";
import { UnitStatusIcon } from "@corelearn/ui/components/unit-status-icon";
import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { EASE_OUT } from "@/lib/motion";

/*
 * Live miniatures of the product, built from the app's own components — the
 * real unit icons, avatar group, progress ring and due badge — so what the
 * page shows is what the product looks like.
 *
 * Each one plays only while it is on screen, and holds its finished state
 * under reduced motion. They are illustrations: every one is hidden from
 * assistive tech, and the copy beside it says what it shows.
 */

/** Steps through `length` states every `ms` while `running`; parked on the last one otherwise. */
function useLoop(length: number, ms: number, running: boolean): number {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setStep((current) => (current + 1) % length);
    }, ms);
    return () => {
      window.clearInterval(timer);
    };
  }, [length, ms, running]);
  return running ? step : length - 1;
}

function usePlaying<T extends Element>() {
  const ref = useRef<T>(null);
  const inView = useInView(ref, { amount: 0.4 });
  const reduce = useReducedMotion();
  return { ref, playing: inView && !reduce, inView, reduce };
}

/* ───────────────────────── build ───────────────────────── */

type Unit = { type: "VIDEO" | "TEXT" | "QUIZ" | "PDF"; title: string; minutes: number };

const OUTLINE: readonly Unit[] = [
  { type: "VIDEO", title: "Why fires start", minutes: 4 },
  { type: "TEXT", title: "Your building’s exits", minutes: 3 },
  { type: "PDF", title: "The evacuation plan", minutes: 2 },
  { type: "QUIZ", title: "Check what you know", minutes: 5 },
];

/** A course outline being rearranged: the reading moves up, a lesson at a time. */
export function LessonOutline() {
  const { ref, playing } = usePlaying<HTMLDivElement>();
  const step = useLoop(4, 1800, playing);
  // Each step lifts one lesson to the top, as an author dragging it would.
  const order = OUTLINE.map((_, index) => (index + step) % OUTLINE.length);

  return (
    <div ref={ref} aria-hidden className="grid gap-2">
      {order.map((at) => {
        const unit = OUTLINE[at];
        if (!unit) return null;
        return (
          <motion.div
            key={unit.title}
            layout
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            className="flex items-center gap-3 rounded-card border border-border bg-card px-3 py-2.5"
          >
            <DotsSixVertical
              size={16}
              weight={ICON_WEIGHT}
              className="text-muted-foreground"
            />
            <UnitStatusIcon type={unit.type} size={18} />
            <span className="flex-1 truncate text-sm">{unit.title}</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {unit.minutes} min
            </span>
          </motion.div>
        );
      })}
      <div className="flex items-center gap-2 pt-2 text-sm font-medium text-primary-strong">
        <CheckCircle size={18} weight="fill" />
        Ready to publish
      </div>
    </div>
  );
}

/** The seven kinds of lesson, as the course outline shows them. */
export function LessonKinds() {
  const { ref, inView } = usePlaying<HTMLDivElement>();
  const kinds = [
    { type: "VIDEO", label: "Video" },
    { type: "TEXT", label: "Reading" },
    { type: "PDF", label: "PDF" },
    { type: "AUDIO", label: "Audio" },
    { type: "EMBED", label: "Embedded page" },
    { type: "QUIZ", label: "Quiz" },
    { type: "ASSIGNMENT", label: "Assignment" },
  ] as const;

  return (
    <div ref={ref} aria-hidden className="flex flex-wrap gap-2">
      {kinds.map((kind, index) => (
        <motion.span
          key={kind.type}
          initial={{ opacity: 0, y: 14, scale: 0.9 }}
          animate={inView ? { opacity: 1, y: 0, scale: 1 } : undefined}
          transition={{ delay: 0.1 + index * 0.07, duration: 0.6, ease: EASE_OUT }}
          className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1.5 text-sm"
        >
          <UnitStatusIcon type={kind.type} state="in-progress" size={16} />
          {kind.label}
        </motion.span>
      ))}
    </div>
  );
}

/* ───────────────────────── enrol ───────────────────────── */

const PEOPLE = [
  "Priya Raman",
  "Tomás Herrera",
  "Aisha Bello",
  "Kenji Watanabe",
  "Marta Kowalska",
  "Dele Adeyemi",
  "Sofia Lind",
].map((name) => ({ name }));

// Fixed dates, so the badge reads the same on the server and in the browser.
const TODAY = new Date(2026, 9, 26);
const IN_A_MONTH = new Date(2026, 10, 25);

/** A group gaining members, each one enrolled the moment they join. */
export function GroupEnrol() {
  const { ref, playing } = usePlaying<HTMLDivElement>();
  const step = useLoop(4, 1600, playing);
  const members = PEOPLE.slice(0, 4 + step);
  const newest = members.at(-1)?.name ?? "";

  return (
    <div ref={ref} aria-hidden className="grid gap-3">
      <div className="flex items-center justify-between gap-3 rounded-card border border-border bg-card px-4 py-3">
        <div className="flex items-center gap-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
            <UsersThree size={18} weight={ICON_WEIGHT} />
          </span>
          <div>
            <p className="text-sm font-medium whitespace-nowrap">Field engineers</p>
            <p className="text-xs text-muted-foreground tabular-nums">
              {members.length} people
            </p>
          </div>
        </div>
        <AvatarGroup people={members} max={3} size="sm" />
      </div>
      <div className="flex items-center gap-2 pl-4 text-muted-foreground">
        <ArrowRight size={14} weight={ICON_WEIGHT} />
        <span className="text-xs">enrols everyone in</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-primary/40 bg-card px-4 py-3">
        <p className="text-sm font-medium">Fire safety basics</p>
        <DueBadge due={IN_A_MONTH} now={TODAY} />
      </div>
      <motion.p
        key={newest}
        // Only somebody joining fades in. Parked, the line is already there.
        initial={playing ? { opacity: 0, y: 6 } : false}
        animate={{ opacity: 1, y: 0 }}
        className="text-xs text-muted-foreground"
      >
        {newest} joined, and was enrolled.
      </motion.p>
    </div>
  );
}

/* ───────────────────────── track ───────────────────────── */

const TEAM = [
  { name: "Priya Raman", value: 100 },
  { name: "Tomás Herrera", value: 64 },
  { name: "Dele Adeyemi", value: 18, overdue: true },
] as const;

/** The team's completion filling in, and the one person who needs a nudge. */
export function TeamProgress() {
  const { ref, inView, reduce } = usePlaying<HTMLDivElement>();
  const shown = inView || reduce;

  return (
    <div ref={ref} aria-hidden className="grid gap-4">
      <div className="flex items-center gap-4">
        <ProgressRing
          value={shown ? 82 : 0}
          size={72}
          strokeWidth={7}
          label="Team completion"
        >
          <span className="font-display text-lg tabular-nums">82%</span>
        </ProgressRing>
        <div>
          <p className="text-sm font-medium">Fire safety basics</p>
          <p className="text-xs text-muted-foreground">14 people, due in 30 days</p>
        </div>
      </div>
      <div className="grid gap-3">
        {TEAM.map((person) => (
          <div
            key={person.name}
            className="grid grid-cols-[7rem_1fr_auto] items-center gap-3"
          >
            <span className="truncate text-sm">{person.name}</span>
            <ProgressBar
              value={shown ? person.value : 0}
              label={`${person.name}’s progress`}
              size="sm"
            />
            {"overdue" in person ? (
              <DueBadge due={new Date(2026, 9, 20)} now={TODAY} />
            ) : (
              <span className="text-xs text-muted-foreground tabular-nums">
                {person.value}%
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ───────────────────────── features ───────────────────────── */

const ANSWERS = ["Water", "Carbon dioxide", "Foam"] as const;

/** A question answered: picked, marked right, and the retry offered for the rest. */
export function QuizPreview() {
  const { ref, playing } = usePlaying<HTMLDivElement>();
  const step = useLoop(3, 1500, playing);
  const picked = step >= 1;
  const marked = step >= 2;

  return (
    <div ref={ref} aria-hidden className="grid gap-2">
      <p className="pb-1 text-sm font-medium">
        Which extinguisher is safe on an electrical fire?
      </p>
      {ANSWERS.map((answer) => {
        const chosen = picked && answer === "Carbon dioxide";
        return (
          <div
            key={answer}
            className={cn(
              "flex items-center justify-between rounded-card border px-3 py-2 text-sm transition-colors duration-300",
              chosen && marked
                ? "border-primary bg-primary-soft text-primary-soft-foreground"
                : chosen
                  ? "border-foreground/40 bg-card"
                  : "border-border bg-card",
            )}
          >
            {answer}
            {chosen && marked ? <Check size={16} weight="bold" /> : null}
          </div>
        );
      })}
      <motion.span
        animate={{ opacity: marked ? 1 : 0, y: marked ? 0 : 6 }}
        className="pt-1 text-xs font-medium text-primary-strong"
      >
        Retry the ones you missed
      </motion.span>
    </div>
  );
}

/** A certificate in miniature, with its seal and the link that checks it. */
export function CertificateMini() {
  return (
    <div
      aria-hidden
      className="relative overflow-hidden rounded-card bg-foreground p-4 text-background"
    >
      <span className="foil-edge pointer-events-none absolute inset-0 rounded-[inherit]" />
      <div className="flex items-center gap-2">
        <BrandMark size={18} />
        <span className="text-[10px] font-semibold tracking-[0.14em]">
          CERTIFICATE OF COMPLETION
        </span>
      </div>
      <p className="pt-3 font-display text-lg">Fire safety basics</p>
      <p className="text-xs opacity-75">Awarded to Ana Reyes</p>
      <p className="pt-3 text-xs font-medium">corelearn.example/v/7F3K2Q</p>
      <span className="absolute top-4 right-4 flex size-10 items-center justify-center rounded-full bg-reward text-reward-foreground shadow-raised">
        <Check size={20} weight="bold" />
      </span>
    </div>
  );
}

const REPORT = [
  { course: "Fire safety", value: 92 },
  { course: "Manual handling", value: 76 },
  { course: "Data protection", value: 58 },
  { course: "Working at height", value: 41 },
] as const;

/** Completion by course, rising into place. */
export function ReportBars() {
  const { ref, inView, reduce } = usePlaying<HTMLDivElement>();
  const shown = inView || reduce;

  return (
    <div ref={ref} aria-hidden className="grid gap-4">
      <div className="flex h-44 gap-3 sm:gap-5">
        {REPORT.map((row, index) => (
          <div key={row.course} className="flex h-full min-w-0 flex-1 flex-col gap-2">
            <div className="relative flex-1">
              <motion.div
                initial={{ scaleY: 0 }}
                animate={{ scaleY: shown ? row.value / 100 : 0 }}
                transition={{ delay: 0.1 + index * 0.09, duration: 1, ease: EASE_OUT }}
                className="absolute inset-0 origin-bottom rounded-t-control bg-linear-to-t from-primary/50 to-primary"
              />
            </div>
            <span className="truncate text-center text-xs">{row.course}</span>
            <span className="text-center text-xs text-muted-foreground tabular-nums">
              {row.value}%
            </span>
          </div>
        ))}
      </div>
      <span className="inline-flex w-fit items-center gap-2 rounded-control border border-border bg-card px-3 py-1.5 text-xs font-medium">
        <DownloadSimple size={14} weight={ICON_WEIGHT} />
        Export CSV
      </span>
    </div>
  );
}

/* ───────────────────────── authoring ───────────────────────── */

const CHECKS = [
  "Every section has a lesson",
  "“Check what you know” has questions",
  "“The evacuation plan” has a file",
] as const;

/** The publish checklist clearing, one fix at a time, until the course can go out. */
export function PublishChecklist() {
  const { ref, playing } = usePlaying<HTMLDivElement>();
  const step = useLoop(CHECKS.length + 2, 1300, playing);
  const fixed = Math.min(step, CHECKS.length);
  const ready = fixed === CHECKS.length;

  return (
    <div ref={ref} aria-hidden className="grid gap-2">
      {CHECKS.map((check, index) => {
        const done = index < fixed;
        return (
          <div
            key={check}
            className={cn(
              "flex items-center gap-3 rounded-card border px-3 py-2.5 text-sm transition-colors duration-500",
              done
                ? "border-border bg-card"
                : "border-warning-foreground/30 bg-warning-soft",
            )}
          >
            {done ? (
              <CheckCircle
                size={18}
                weight="fill"
                className="shrink-0 text-primary-strong"
              />
            ) : (
              <WarningCircle
                size={18}
                weight={ICON_WEIGHT}
                className="shrink-0 text-warning-foreground"
              />
            )}
            <span className={cn(!done && "text-warning-foreground")}>{check}</span>
          </div>
        );
      })}
      <div
        className={cn(
          "mt-2 inline-flex w-fit items-center gap-2 rounded-control px-4 py-2 text-sm font-medium transition-colors duration-500",
          ready ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
        )}
      >
        {ready ? "Publish" : `${String(CHECKS.length - fixed)} to fix before publishing`}
      </div>
    </div>
  );
}

/* ───────────────────────── running it ───────────────────────── */

const QUEUE = [
  { name: "Priya Raman", work: "Hazard report", waiting: "3 days" },
  { name: "Tomás Herrera", work: "Site walk-through", waiting: "1 day" },
  { name: "Aisha Bello", work: "Fire plan", waiting: "4 hours" },
  { name: "Kenji Watanabe", work: "Risk assessment", waiting: "1 hour" },
] as const;

/** The grading queue, oldest first: the top one is marked and the rest move up. */
export function GradingQueue() {
  const { ref, playing } = usePlaying<HTMLDivElement>();
  const step = useLoop(QUEUE.length, 1700, playing);
  const waiting = [...QUEUE.slice(step), ...QUEUE.slice(0, step)].slice(0, 3);

  return (
    <div ref={ref} aria-hidden className="grid gap-2">
      <AnimatePresence initial={false} mode="popLayout">
        {waiting.map((item, index) => (
          <motion.div
            key={item.name}
            layout
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            className="flex items-center gap-3 rounded-card border border-border bg-card px-3 py-2.5"
          >
            <span className="flex-1 truncate text-sm">
              <span className="font-medium">{item.name}</span>
              <span className="text-muted-foreground"> · {item.work}</span>
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {item.waiting}
            </span>
            {index === 0 ? (
              <span className="tone-chip rounded-control px-2.5 py-1 text-xs font-medium">
                Mark
              </span>
            ) : null}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
