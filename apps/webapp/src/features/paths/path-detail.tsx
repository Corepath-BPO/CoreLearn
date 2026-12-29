"use client";

import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle,
  Lock,
  PlayCircle,
  SealCheck,
} from "@phosphor-icons/react/dist/ssr";
import { usePath } from "@corelearn/api-client";
import type { PathStep } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { ProgressRing } from "@corelearn/ui/components/progress-ring";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { TimeLeft } from "@corelearn/ui/components/time-left";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import { formatDuration } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import { courseHref } from "@/features/course/course-origin";
import { HomeError } from "@/features/home/home-error";

import { pathPercent } from "./path-progress";

const STEP_ICON: Record<PathStep["status"], PhosphorIcon> = {
  COMPLETED: CheckCircle,
  CURRENT: PlayCircle,
  AVAILABLE: PlayCircle,
  LOCKED: Lock,
};

const STEP_LABEL: Record<PathStep["status"], string> = {
  COMPLETED: "Done",
  CURRENT: "In progress",
  AVAILABLE: "Not started",
  LOCKED: "Locked",
};

function DetailSkeleton() {
  return (
    <div className="space-y-4" aria-busy>
      <Skeleton className="h-8 w-1/2" />
      <Skeleton className="h-4 w-2/3" />
      {[0, 1, 2].map((row) => (
        <Skeleton key={row} className="h-28 w-full rounded-card" />
      ))}
    </div>
  );
}

/**
 * One step of the path.
 *
 * The marker and the connecting line make the order legible at a glance, but
 * the order is also in the heading text ("Step 2 of 3") — a journey drawn only
 * with dots and a line is a journey a screen reader cannot walk.
 */
function Step({
  step,
  index,
  total,
  pathSlug,
}: {
  step: PathStep;
  index: number;
  total: number;
  pathSlug: string;
}) {
  const Icon = STEP_ICON[step.status];
  const done = step.status === "COMPLETED";
  const current = step.status === "CURRENT";
  const locked = step.status === "LOCKED";

  return (
    <li className="relative flex gap-4 pb-6 last:pb-0">
      {/* The line joins this marker to the next one, so the last step has none. */}
      {index < total - 1 ? (
        <span
          aria-hidden
          className={cn(
            "absolute top-11 bottom-0 left-[19px] w-0.5",
            done ? "bg-primary" : "bg-border",
          )}
        />
      ) : null}

      <span
        aria-hidden
        className={cn(
          "z-10 flex size-10 shrink-0 items-center justify-center rounded-full border-2",
          done
            ? "border-primary bg-primary text-primary-foreground"
            : current
              ? "border-primary bg-primary-soft text-primary-soft-foreground"
              : locked
                ? "border-border bg-muted text-muted-foreground"
                : "border-border bg-card text-muted-foreground",
        )}
      >
        <Icon size={20} weight={done ? "fill" : ICON_WEIGHT} />
      </span>

      <div
        className={cn(
          "min-w-0 flex-1 rounded-card border bg-card p-5",
          current ? "border-primary shadow-raised" : "border-border",
          locked && "opacity-80",
        )}
      >
        <p className="text-sm text-muted-foreground">
          Step {index + 1} of {total} · {STEP_LABEL[step.status]}
        </p>
        <h2 className="pt-1 font-display text-lg text-balance">{step.course.title}</h2>
        <p className="max-w-reading pt-1 text-pretty text-muted-foreground">
          {step.course.summary}
        </p>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-4">
          {step.progressPercent > 0 && !done ? (
            <div className="min-w-48 flex-1">
              <ProgressBar
                size="sm"
                showPercent
                value={step.progressPercent}
                label={`${step.course.title} progress`}
                minutesRemaining={step.minutesRemaining}
              />
            </div>
          ) : (
            <TimeLeft
              minutes={done ? 0 : step.course.estimatedMinutes}
              showIcon={!done}
              size="sm"
            />
          )}

          {locked ? (
            <p className="text-sm text-muted-foreground">
              Finish the step before this one to unlock it.
            </p>
          ) : (
            <Button variant={current ? "default" : "outline"} size="sm" asChild>
              <Link href={courseHref(step.course.slug, `path:${pathSlug}`)}>
                {done ? "Review it" : current ? "Continue" : "Start"}
              </Link>
            </Button>
          )}
        </div>
      </div>
    </li>
  );
}

/**
 * A learning path as the journey through it.
 *
 * Progress is stated both ways: a percentage, so a path reads like every
 * course and the paths list, and the courses finished, because a path is a
 * countable list of things and "2 of 3 done" is a sentence someone can act on.
 * DECISIONS 275.
 */
export function PathDetailView({ slug }: { slug: string }) {
  const path = usePath(slug);

  if (path.isPending) return <DetailSkeleton />;

  if (path.error || !path.data) {
    return (
      <HomeError
        error={path.error ?? new Error("That path is not here.")}
        onRetry={() => void path.refetch()}
        title="This path could not load"
      />
    );
  }

  const data = path.data;
  const total = data.steps.length;
  const allDone = data.completedCount === total && total > 0;
  const percent = pathPercent(data);

  return (
    <>
      <PageHeader
        title={data.title}
        description={data.description}
        above={
          <Button variant="ghost" size="sm" asChild className="-ml-3">
            <Link href="/paths">
              <ArrowLeft weight={ICON_WEIGHT} />
              All paths
            </Link>
          </Button>
        }
        below={
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex items-center gap-3">
              <ProgressRing
                value={percent}
                size={52}
                strokeWidth={5}
                label={`${data.title} progress`}
              >
                <span className="text-xs font-semibold">{percent}%</span>
              </ProgressRing>
              <p className="font-medium">
                {allDone
                  ? "Every course finished"
                  : `${String(data.completedCount)} of ${String(total)} courses done`}
              </p>
            </div>
            {!allDone && data.totalMinutesRemaining > 0 ? (
              <p className="text-muted-foreground">
                {formatDuration(data.totalMinutesRemaining)} left in total
              </p>
            ) : null}
            {data.certificateTemplateId !== null ? (
              <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <SealCheck size={16} weight={ICON_WEIGHT} aria-hidden />
                {allDone
                  ? "Your certificate is ready"
                  : "Finish every course for the certificate"}
              </p>
            ) : null}
          </div>
        }
      />

      {!data.enforceOrder ? (
        <p className="pb-5 text-sm text-muted-foreground">
          These can be taken in any order — the numbers are a suggestion, not a rule.
        </p>
      ) : null}

      <ol className="max-w-3xl">
        {data.steps.map((step, index) => (
          <Step
            key={step.course.id}
            step={step}
            index={index}
            total={total}
            pathSlug={slug}
          />
        ))}
      </ol>
    </>
  );
}
