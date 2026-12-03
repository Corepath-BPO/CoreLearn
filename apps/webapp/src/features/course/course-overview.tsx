"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import {
  CaretDown,
  Certificate,
  Check,
  CheckCircle,
  ListNumbers,
  Lock,
  PlayCircle,
  SealCheck,
} from "@phosphor-icons/react/dist/ssr";
import {
  useCourse,
  useCourseOutline,
  useEnrollmentForCourse,
} from "@corelearn/api-client";
import type { CourseOutline, OutlineUnit } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { DueBadge } from "@corelearn/ui/components/due-badge";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { LevelTag } from "@corelearn/ui/components/level-tag";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { UnitStatusIcon } from "@corelearn/ui/components/unit-status-icon";
import { ErrorIllustration } from "@corelearn/ui/components/illustrations";
import {
  formatDuration,
  formatTimeLeft,
  formatUnitCount,
} from "@corelearn/ui/lib/format";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { lessonTotals, modulesOf } from "@/features/course/outline-progress";
import { toDate } from "@/lib/dates";

/** What kind of lesson it is, as its row says it. */
const KIND: Record<OutlineUnit["type"], string> = {
  TEXT: "Reading",
  VIDEO: "Video",
  PDF: "Document",
  AUDIO: "Recording",
  EMBED: "Interactive",
  QUIZ: "Quiz",
  ASSIGNMENT: "Assignment",
  SURVEY: "Survey",
};

function Tile({ value, label }: { value: ReactNode; label: string }) {
  return (
    <li className="flex flex-col gap-0.5 rounded-card border border-border bg-background px-4 py-3.5">
      <span className="font-display text-[28px] leading-[1.1] font-semibold tabular-nums">
        {value}
      </span>
      <span className="text-sm text-muted-foreground">{label}</span>
    </li>
  );
}

function Pill({
  children,
  tone = "plain",
}: {
  children: ReactNode;
  tone?: "plain" | "green";
}) {
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-0.5 text-[13px]",
        tone === "green"
          ? "bg-primary-soft font-semibold text-primary-strong"
          : "border border-border bg-muted font-medium",
      )}
    >
      {children}
    </span>
  );
}

/**
 * Course home: what a course holds before anyone starts it, and where they
 * are in it once they have. DECISIONS 275.
 *
 * The hero says how big it is — modules, lessons, minutes, a certificate —
 * and the progress card how far along the learner is, as a percentage and
 * what is left, with the one button that goes on: Start, Continue or Review,
 * always to the exact lesson they would land on. Below, the modules fold and
 * unfold, each with its own percentage. Learner home's Continue comes here
 * rather than straight into the player, so the shape of the course is the
 * first thing seen.
 */
export function CourseOverview({ slug }: { slug: string }) {
  const course = useCourse(slug);
  const enrollment = useEnrollmentForCourse(slug);
  const outline = useCourseOutline(course.data?.id ?? "");
  // Which modules are unfolded, once somebody has said; until then, the
  // defaults below.
  const [opened, setOpened] = useState<ReadonlySet<string> | null>(null);

  if (course.isPending) {
    return (
      <div className="space-y-6" aria-busy>
        <Skeleton className="h-72 w-full rounded-hero" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-20 w-full rounded-hero" />
        <Skeleton className="h-20 w-full rounded-hero" />
      </div>
    );
  }

  if (course.error || !course.data) {
    return (
      <EmptyState
        illustration={<ErrorIllustration />}
        title="That course could not be found"
        body={course.error?.message ?? "It may have been archived since you last saw it."}
        action={
          <Button asChild>
            <Link href="/learning">Back to my learning</Link>
          </Button>
        }
      />
    );
  }

  const detail = course.data;
  const enrolled = enrollment.data ?? null;
  const outlineData: CourseOutline | undefined = outline.data;
  const isComplete = enrolled?.enrollment.status === "COMPLETED";
  const percent = enrolled?.enrollment.progressPercent ?? 0;
  const started = percent > 0;

  const units = outlineData?.sections.flatMap((section) => section.units) ?? [];
  const firstUnitId = units[0]?.id ?? null;
  const targetUnitId = enrolled?.nextUnitId ?? firstUnitId;
  const targetUnit = units.find((unit) => unit.id === targetUnitId);
  const modules = outlineData ? modulesOf(outlineData) : [];
  const totals = outlineData ? lessonTotals(outlineData) : null;
  const lessonCount = totals?.total ?? detail.unitCount;
  const nextModule = outlineData
    ? outlineData.sections.findIndex((section) =>
        section.units.some((unit) => unit.id === targetUnitId),
      )
    : -1;

  const actionLabel = isComplete
    ? "Review course"
    : started
      ? "Continue lesson"
      : "Start course";
  const actionHref = targetUnitId ? `/learn/${detail.slug}/${targetUnitId}` : null;
  const timeLine = isComplete
    ? "Finished"
    : started && enrolled
      ? formatTimeLeft(enrolled.enrollment.minutesRemaining)
      : `About ${formatDuration(detail.estimatedMinutes)}`;
  const doneLine = totals
    ? `${String(totals.done)} of ${String(totals.total)} lessons done`
    : formatUnitCount(lessonCount);
  const nextLead =
    isComplete || nextModule < 0 || !targetUnit
      ? null
      : started
        ? `Up next in Module ${String(nextModule + 1)}:`
        : `Starts with Module ${String(nextModule + 1)}:`;

  // Unfolded by default: every module before starting, so the whole course
  // can be seen; afterwards only the one with the next lesson in it.
  const defaults = new Set(
    outlineData?.sections
      .filter((_section, index) =>
        !started ? true : !isComplete && index === nextModule,
      )
      .map((section) => section.id) ?? [],
  );
  const shown = opened ?? defaults;
  const allOpen = modules.length > 0 && modules.every((entry) => shown.has(entry.id));

  const toggle = (id: string) => {
    const next = new Set(shown);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOpened(next);
  };

  const cta = actionHref ? (
    <Button size="lg" className="h-13 w-full text-[17px] font-bold" asChild>
      <Link href={actionHref as never}>
        <PlayCircle weight="fill" />
        {actionLabel}
      </Link>
    </Button>
  ) : null;

  return (
    <div className="flex flex-col gap-10 pb-32 md:pb-0">
      <section className="flex flex-wrap items-start gap-9 rounded-hero border border-border bg-card px-5 pt-7 pb-8 sm:px-8 sm:pt-9 sm:pb-10">
        <div className="flex min-w-0 flex-[999_1_32.5rem] flex-col gap-4">
          <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
            <Link
              href="/learning"
              className="font-medium text-primary-strong underline-offset-4 hover:underline"
            >
              My learning
            </Link>
            <span className="px-2" aria-hidden>
              /
            </span>
            {detail.category}
          </nav>
          <div className="flex flex-wrap items-center gap-2">
            <Pill>{detail.category}</Pill>
            {detail.level ? <LevelTag level={detail.level} /> : null}
            {enrolled && enrolled.enrollment.source !== "SELF" ? (
              <Pill tone="green">Assigned to you</Pill>
            ) : null}
            {enrolled ? (
              <DueBadge due={toDate(enrolled.enrollment.dueAt)} completed={isComplete} />
            ) : null}
          </div>
          <h1 className="font-display text-[clamp(2rem,4vw,2.875rem)] leading-[1.08] font-semibold tracking-[-0.02em] text-balance">
            {detail.title}
          </h1>
          {detail.summary ? (
            <p className="max-w-160 text-lg leading-[1.55] text-pretty text-foreground/80">
              {detail.summary}
            </p>
          ) : null}

          <ul
            aria-label="At a glance"
            className="mt-2 grid max-w-160 grid-cols-[repeat(auto-fit,minmax(min(100%,8.125rem),1fr))] gap-3 max-sm:grid-cols-3"
          >
            {outlineData ? (
              <Tile
                value={modules.length}
                label={modules.length === 1 ? "module" : "modules"}
              />
            ) : null}
            <Tile value={lessonCount} label={lessonCount === 1 ? "lesson" : "lessons"} />
            <Tile value={formatDuration(detail.estimatedMinutes)} label="in total" />
            {detail.certificateTemplateId ? (
              <li className="flex flex-col gap-0.5 rounded-card border border-border bg-background px-4 py-3.5 max-sm:hidden">
                <SealCheck
                  size={30}
                  weight={ICON_WEIGHT}
                  aria-hidden
                  className="text-primary-strong"
                />
                <span className="text-sm text-muted-foreground">
                  certificate at the end
                </span>
              </li>
            ) : null}
          </ul>
        </div>

        <aside
          aria-label="Your progress"
          className="hidden max-w-105 flex-[1_1_20rem] flex-col gap-4 rounded-hero border border-border bg-background p-6 md:flex"
        >
          {enrolled ? (
            <>
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="text-[15px] font-semibold text-muted-foreground">
                  Your progress
                </h2>
                <span className="text-sm text-muted-foreground">{timeLine}</span>
              </div>
              <p className="flex flex-wrap items-baseline gap-x-2.5">
                <span
                  className={cn(
                    "font-display text-[44px] leading-none font-bold tabular-nums",
                    started && "text-primary-strong",
                  )}
                >
                  {percent}%
                </span>
                <span className="text-muted-foreground">{doneLine}</span>
              </p>
              <div
                role="progressbar"
                aria-label={`${detail.title} progress`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                className="h-2 overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-2 rounded-full bg-primary"
                  style={{ width: `${String(percent)}%` }}
                />
              </div>
              {cta}
              {nextLead && targetUnit ? (
                <p className="text-sm text-pretty text-muted-foreground">
                  {nextLead}{" "}
                  <span className="font-medium text-foreground">{targetUnit.title}</span>
                </p>
              ) : null}
            </>
          ) : (
            <>
              <h2 className="font-display text-lg">Not enrolled yet</h2>
              <p className="text-sm text-pretty text-muted-foreground">
                You can still see what is in it. Enrolling from the catalog puts it in My
                learning.
              </p>
              {cta}
            </>
          )}
        </aside>
      </section>

      {detail.prerequisiteCourseIds.length > 0 ? (
        <div className="rounded-card border border-warning-foreground/25 bg-warning-soft p-5">
          <h2 className="font-display text-lg text-warning-foreground">
            Finish these first
          </h2>
          <p className="mt-2 text-sm text-pretty text-warning-foreground">
            {formatUnitCount(detail.prerequisiteCourseIds.length).replace(
              "lesson",
              "course",
            )}{" "}
            unlock this one.
          </p>
        </div>
      ) : null}

      <section aria-labelledby="content-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2
              id="content-heading"
              className="font-display text-[28px] font-semibold tracking-[-0.01em]"
            >
              Course content
            </h2>
            <p className="text-muted-foreground">
              {outlineData
                ? `${String(modules.length)} ${modules.length === 1 ? "module" : "modules"} · `
                : ""}
              {formatUnitCount(lessonCount)}
              {detail.lessonsInOrder ? " · lessons open one after another" : ""}
            </p>
          </div>
          {modules.length > 1 ? (
            <Button
              variant="outline"
              className="font-semibold"
              onClick={() => {
                setOpened(
                  allOpen ? new Set() : new Set(modules.map((entry) => entry.id)),
                );
              }}
            >
              {allOpen ? "Fold all modules" : "Unfold all modules"}
            </Button>
          ) : null}
        </div>

        {outline.isPending ? (
          <div className="space-y-3" aria-busy>
            {[0, 1, 2].map((row) => (
              <Skeleton key={row} className="h-19 w-full rounded-hero" />
            ))}
          </div>
        ) : outlineData ? (
          outlineData.sections.map((section, sectionIndex) => {
            const counts = modules[sectionIndex];
            if (!counts) return null;
            const expanded = shown.has(section.id);
            const isDone = counts.total > 0 && counts.done === counts.total;
            const inProgress = counts.done > 0 && !isDone;
            const holdsNext =
              enrolled !== null && sectionIndex === nextModule && !isComplete;
            const status = isDone
              ? "Done · 100%"
              : inProgress
                ? `${String(counts.done)} of ${String(counts.total)} done · ${String(counts.percent)}%`
                : holdsNext
                  ? "Up next"
                  : "Not started";
            const panelId = `module-${section.id}`;

            return (
              <article
                key={section.id}
                className={cn(
                  "overflow-hidden rounded-hero border bg-card",
                  holdsNext ? "border-primary/45" : "border-border",
                )}
              >
                <h3>
                  <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={panelId}
                    onClick={() => {
                      toggle(section.id);
                    }}
                    className="flex min-h-19 w-full items-center gap-4 px-4 py-4 text-left focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset sm:px-5"
                  >
                    {isDone ? (
                      <span
                        aria-hidden
                        className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground"
                      >
                        <Check size={22} weight="bold" />
                      </span>
                    ) : (
                      <span
                        aria-hidden
                        className={cn(
                          "flex size-11 shrink-0 items-center justify-center rounded-full border font-display text-[19px] font-semibold",
                          holdsNext
                            ? "border-primary/45 bg-primary-soft text-primary-strong"
                            : "border-border bg-muted",
                        )}
                      >
                        {counts.number}
                      </span>
                    )}
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-[13px] font-semibold text-muted-foreground">
                        Module {counts.number}
                      </span>
                      <span className="font-display text-xl leading-tight font-semibold">
                        {section.title}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1.5 max-sm:hidden">
                      <span className="text-sm whitespace-nowrap text-muted-foreground">
                        {formatUnitCount(counts.total)} · {formatDuration(counts.minutes)}
                      </span>
                      <span
                        className={cn(
                          "text-[13px] font-semibold whitespace-nowrap",
                          isDone || inProgress || holdsNext
                            ? "text-primary-strong"
                            : "text-muted-foreground",
                        )}
                      >
                        {status}
                      </span>
                    </span>
                    <CaretDown
                      size={20}
                      weight="bold"
                      aria-hidden
                      className={cn(
                        "shrink-0 text-muted-foreground transition-transform duration-200",
                        expanded && "rotate-180",
                      )}
                    />
                  </button>
                </h3>
                <p className="-mt-2 px-4 pb-3 pl-[4.75rem] text-[13px] text-muted-foreground sm:hidden">
                  {formatUnitCount(counts.total)} · {formatDuration(counts.minutes)} ·{" "}
                  {status}
                </p>
                {inProgress ? (
                  <div
                    className="mx-5 h-1 overflow-hidden rounded-full bg-muted"
                    aria-hidden
                  >
                    <div
                      className="h-1 bg-primary"
                      style={{ width: `${String(counts.percent)}%` }}
                    />
                  </div>
                ) : null}
                {expanded ? (
                  <ol id={panelId} className="flex flex-col gap-0.5 px-3 pt-2 pb-3">
                    {section.units.map((unit) => (
                      <LessonRow
                        key={unit.id}
                        unit={unit}
                        courseSlug={detail.slug}
                        isNext={
                          enrolled !== null && !isComplete && unit.id === targetUnitId
                        }
                        nextLabel={started ? "Continue" : "Start here"}
                      />
                    ))}
                  </ol>
                ) : null}
              </article>
            );
          })
        ) : null}
      </section>

      <section
        aria-label="About this course"
        className="flex flex-wrap gap-x-10 gap-y-6 border-t border-border pt-2"
      >
        {detail.description ? (
          <div className="flex min-w-0 flex-[999_1_30rem] flex-col gap-2.5 pt-6">
            <h2 className="font-display text-[22px] font-semibold">About this course</h2>
            <div
              className="max-w-170 leading-[1.7] text-foreground/80 [&_p]:my-3 [&>*:first-child]:mt-0"
              // Authored in the course builder.
              dangerouslySetInnerHTML={{ __html: detail.description }}
            />
          </div>
        ) : null}
        <div className="flex flex-[1_1_18.75rem] flex-col gap-3 pt-6">
          <h2 className="font-display text-[22px] font-semibold">How you finish</h2>
          <ul className="flex flex-col gap-2.5 text-foreground/80">
            <li className="flex gap-2.5">
              <CheckCircle
                size={20}
                weight={ICON_WEIGHT}
                aria-hidden
                className="mt-0.5 shrink-0 text-primary-strong"
              />
              A lesson counts once you reach its last part. A video may ask you to watch
              some of it before you go on.
            </li>
            {detail.lessonsInOrder ? (
              <li className="flex gap-2.5">
                <ListNumbers
                  size={20}
                  weight={ICON_WEIGHT}
                  aria-hidden
                  className="mt-0.5 shrink-0 text-primary-strong"
                />
                Lessons open one after another.
              </li>
            ) : null}
            <li className="flex gap-2.5">
              <Certificate
                size={20}
                weight={ICON_WEIGHT}
                aria-hidden
                className="mt-0.5 shrink-0 text-primary-strong"
              />
              {detail.certificateTemplateId
                ? "Finish every lesson for your certificate of completion."
                : "Finish every lesson to complete the course."}
            </li>
          </ul>
        </div>
      </section>

      {/* On a phone the progress and the way on stay at hand, above the tab bar. */}
      {cta ? (
        <div className="fixed inset-x-0 bottom-16 z-30 flex flex-col gap-2 border-t border-border bg-background/95 px-4 pt-3 pb-4 backdrop-blur md:hidden">
          {enrolled ? (
            <div className="flex items-center gap-2.5">
              <span className="font-display text-lg font-bold tabular-nums">
                {percent}%
              </span>
              <span
                className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label={`${detail.title} progress`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
              >
                <span
                  className="block h-1.5 rounded-full bg-primary"
                  style={{ width: `${String(percent)}%` }}
                />
              </span>
              <span className="text-[13px] text-muted-foreground">
                {totals ? `${String(totals.done)} of ${String(totals.total)}` : ""}
                {totals ? " · " : ""}
                {timeLine}
              </span>
            </div>
          ) : null}
          {cta}
        </div>
      ) : null}
    </div>
  );
}

function LessonRow({
  unit,
  courseSlug,
  isNext,
  nextLabel,
}: {
  unit: OutlineUnit;
  courseSlug: string;
  isNext: boolean;
  nextLabel: string;
}) {
  const minutes = (
    <span className="w-14 shrink-0 text-right text-sm text-muted-foreground tabular-nums">
      {formatDuration(unit.estimatedMinutes)}
    </span>
  );

  if (unit.status === "locked") {
    return (
      <li>
        <span
          aria-disabled
          title="Finish the lesson before this one to unlock it"
          className="flex min-h-13 cursor-not-allowed items-center gap-3.5 rounded-card px-3 py-2 opacity-60"
        >
          <Lock
            size={22}
            weight={ICON_WEIGHT}
            aria-hidden
            className="shrink-0 text-muted-foreground"
          />
          <span className="flex min-w-0 flex-1 flex-col">
            <span>
              {unit.title}
              <span className="sr-only">, locked</span>
            </span>
            <span className="text-[13px] text-muted-foreground">
              {KIND[unit.type]} · opens after the lesson before it
            </span>
          </span>
          {minutes}
        </span>
      </li>
    );
  }

  return (
    <li>
      <Link
        href={`/learn/${courseSlug}/${unit.id}` as never}
        aria-current={isNext ? "step" : undefined}
        className={cn(
          "flex min-h-13 items-center gap-3.5 rounded-card px-3 py-2 transition-colors duration-150",
          isNext ? "bg-primary-soft" : "hover:bg-muted",
        )}
      >
        {isNext ? (
          <PlayCircle
            size={22}
            weight={ICON_WEIGHT}
            aria-hidden
            className="shrink-0 text-primary-strong"
          />
        ) : (
          <UnitStatusIcon type={unit.type} state={unit.status} size={22} />
        )}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={cn(isNext ? "font-semibold" : "font-medium")}>
            {unit.title}
          </span>
          <span className="text-[13px] text-muted-foreground">
            {KIND[unit.type]}
            {unit.status === "completed" ? " · done" : ""}
          </span>
        </span>
        {isNext ? (
          <span className="shrink-0 rounded-full bg-primary px-2.5 py-1 text-[13px] font-bold text-primary-foreground max-sm:hidden">
            {nextLabel}
          </span>
        ) : null}
        {minutes}
      </Link>
    </li>
  );
}
