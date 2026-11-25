"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle, Circle } from "@phosphor-icons/react/dist/ssr";
import { useAdminDashboard } from "@corelearn/api-client";
import type { CompletionPoint, DashboardAction } from "@corelearn/contracts";

import { PageHeader } from "@corelearn/ui/components/page-header";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import {
  formatCount,
  formatRelativeDay,
  formatShortDate,
} from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import { HomeError } from "@/features/home/home-error";
import { useArea, useAreaHref } from "@/lib/area";

const TONE_STYLES: Record<DashboardAction["tone"], string> = {
  urgent: "border-destructive/40 bg-destructive/5",
  attention: "border-warning-foreground/30 bg-warning-soft",
  neutral: "border-border bg-card",
};

const TONE_TEXT: Record<DashboardAction["tone"], string> = {
  urgent: "text-destructive",
  attention: "text-warning-foreground",
  neutral: "text-foreground",
};

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((card) => (
          <Skeleton key={card} className="h-28 w-full rounded-card" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-64 w-full rounded-card" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    </div>
  );
}

/**
 * Completions over the last thirty days.
 *
 * Bars rather than a line, and no axis: the shape is the message — whether
 * last week looked like the week before — and precise daily values belong in
 * Reports, where you can sort and export them. Every bar carries its own
 * number as an accessible name, so the chart is readable without seeing it.
 */
function CompletionsChart({ points }: { points: readonly CompletionPoint[] }) {
  const peak = Math.max(1, ...points.map((point) => point.completions));
  const total = points.reduce((sum, point) => sum + point.completions, 0);

  return (
    <section
      aria-labelledby="completions-heading"
      className="rounded-card border border-border bg-card p-6"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-5">
        <h2 id="completions-heading" className="font-medium">
          Completions
        </h2>
        <p className="text-sm text-muted-foreground">
          {formatCount(total)} in the last 30 days
        </p>
      </div>

      {total === 0 ? (
        <p className="py-8 text-center text-muted-foreground">
          Nobody has finished a course in the last month.
        </p>
      ) : (
        <ol className="flex h-32 items-end gap-1" aria-label="Completions per day">
          {points.map((point) => {
            const height = Math.round((point.completions / peak) * 100);
            const day = formatShortDate(new Date(point.date));
            return (
              <li
                key={point.date}
                className="flex h-full flex-1 items-end"
                title={`${day}: ${String(point.completions)}`}
              >
                <span
                  className={cn(
                    "w-full rounded-t-[3px]",
                    point.completions === 0 ? "bg-muted" : "bg-primary",
                  )}
                  style={{ height: `${String(Math.max(height, 2))}%` }}
                >
                  <span className="sr-only">
                    {day}: {point.completions}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/**
 * The admin dashboard.
 *
 * The action cards come first and each carries its own next step — the
 * contract puts the count and the link in the same object precisely so a
 * screen cannot show "12 overdue" with nowhere to go. Numbers you can only
 * read are further down.
 */
export function AdminDashboard() {
  const dashboard = useAdminDashboard();
  const area = useArea();
  const href = useAreaHref();
  // The instructor area's is about the courses they teach. DECISIONS 216.
  const title = area === "teach" ? "Teaching" : "Dashboard";

  if (dashboard.isPending) {
    return (
      <>
        <PageHeader title={title} description="What needs you, and how it is going." />
        <DashboardSkeleton />
      </>
    );
  }

  if (dashboard.error || !dashboard.data) {
    return (
      <>
        <PageHeader title={title} />
        <HomeError
          error={dashboard.error ?? new Error("Nothing came back.")}
          onRetry={() => void dashboard.refetch()}
          title="The dashboard could not load"
        />
      </>
    );
  }

  const data = dashboard.data;
  const activeShare =
    data.totalLearners === 0
      ? 0
      : Math.round((data.activeLearners30Days / data.totalLearners) * 100);

  return (
    <>
      <PageHeader
        title={title}
        description={
          area === "teach"
            ? "Your courses, your learners, and what needs marking."
            : "What needs you, and how it is going."
        }
      />

      {data.setupChecklist ? (
        <section
          aria-labelledby="setup-heading"
          className="mb-8 rounded-card border border-primary bg-primary-soft p-6"
        >
          <h2 id="setup-heading" className="font-display text-lg">
            Getting set up
          </h2>
          <p className="pt-1 pb-4 text-pretty">
            Five things that take this from empty to running.
          </p>
          <ol className="space-y-2">
            {data.setupChecklist.map((task) => (
              <li key={task.id}>
                <Link
                  href={task.href as never}
                  className="group flex items-center gap-3 rounded-control px-2 py-1.5 transition-colors duration-150 hover:bg-background/60"
                >
                  {task.done ? (
                    <CheckCircle
                      size={20}
                      weight="fill"
                      aria-hidden
                      className="shrink-0 text-primary-strong"
                    />
                  ) : (
                    <Circle
                      size={20}
                      weight={ICON_WEIGHT}
                      aria-hidden
                      className="shrink-0 text-muted-foreground"
                    />
                  )}
                  <span className={cn("flex-1", task.done && "text-muted-foreground")}>
                    {task.label}
                  </span>
                  <span className="sr-only">{task.done ? "Done" : "Not done yet"}</span>
                  {!task.done ? (
                    <ArrowRight
                      size={16}
                      weight={ICON_WEIGHT}
                      aria-hidden
                      className="text-primary-strong transition-transform duration-150 group-hover:translate-x-0.5"
                    />
                  ) : null}
                </Link>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* As many across as fit, so five cards make one row on a laptop rather
          than four and a stray. The whole card is the link, so it never has to
          squeeze a button into a narrow column. */}
      <ul className="grid gap-4 pb-8 sm:grid-cols-[repeat(auto-fit,minmax(9rem,1fr))]">
        {data.actions.map((action) => (
          <li key={action.kind}>
            <Link
              href={action.href as never}
              className={cn(
                "group flex h-full flex-col rounded-card border p-5 transition-colors duration-150 hover:border-primary/60",
                "focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                TONE_STYLES[action.tone],
              )}
            >
              <p
                className={cn(
                  "font-display text-3xl tabular-nums",
                  TONE_TEXT[action.tone],
                )}
              >
                {formatCount(action.count)}
              </p>
              <p className="pt-1 pb-4 text-pretty">{action.label}</p>
              <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-primary-strong">
                {action.actionLabel}
                <ArrowRight
                  weight={ICON_WEIGHT}
                  aria-hidden
                  className="shrink-0 transition-transform duration-150 group-hover:translate-x-0.5"
                />
              </span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid gap-6 lg:grid-cols-2">
        <CompletionsChart points={data.completions30Days} />

        <section
          aria-labelledby="people-heading"
          className="rounded-card border border-border bg-card p-6"
        >
          <h2 id="people-heading" className="pb-5 font-medium">
            People
          </h2>
          <p className="font-display text-3xl tabular-nums">
            {formatCount(data.activeLearners30Days)}
            <span className="font-sans text-base font-normal text-muted-foreground">
              {` of ${formatCount(data.totalLearners)} learned something this month`}
            </span>
          </p>
          <div className="pt-4">
            <ProgressBar
              value={activeShare}
              label={`${String(activeShare)}% of learners were active in the last 30 days`}
            />
          </div>
        </section>
      </div>

      <div className="grid gap-6 pt-6 lg:grid-cols-2">
        <section
          aria-labelledby="top-courses-heading"
          className="rounded-card border border-border bg-card p-6"
        >
          <h2 id="top-courses-heading" className="pb-5 font-medium">
            Most taken
          </h2>
          {data.topCourses.length === 0 ? (
            <p className="text-muted-foreground">Nothing is enrolled on yet.</p>
          ) : (
            <ol className="space-y-4">
              {data.topCourses.map((course) => (
                <li key={course.courseId}>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1.5">
                    <Link
                      href={href(`/courses/${course.courseId}`)}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {course.title}
                    </Link>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {course.completed} of {course.enrolled} finished
                    </p>
                  </div>
                  <ProgressBar
                    size="sm"
                    value={course.completionRate}
                    label={`${course.title}: ${String(course.completionRate)}% finished`}
                  />
                </li>
              ))}
            </ol>
          )}
        </section>

        <section
          aria-labelledby="activity-heading"
          className="rounded-card border border-border bg-card p-6"
        >
          <h2 id="activity-heading" className="pb-5 font-medium">
            Lately
          </h2>
          {data.recentActivity.length === 0 ? (
            // Not "today": the feed is the latest few events, whenever they were.
            <p className="text-muted-foreground">Nothing has happened yet.</p>
          ) : (
            <ul className="space-y-3">
              {data.recentActivity.slice(0, 8).map((event) => (
                <li key={event.id} className="flex items-baseline gap-3">
                  {/* The summary is what they did ("completed …"); who did it
                      comes first. DECISIONS 241. */}
                  <p className="min-w-0 flex-1 text-pretty">
                    <span className="font-medium">
                      {event.actor.firstName} {event.actor.lastName}
                    </span>{" "}
                    {event.summary}
                  </p>
                  <p className="shrink-0 text-sm text-muted-foreground">
                    {formatRelativeDay(new Date(event.createdAt))}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
