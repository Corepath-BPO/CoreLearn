"use client";

import Link from "next/link";
import { ArrowRight, Path as PathIcon, SealCheck } from "@phosphor-icons/react/dist/ssr";
import { usePathDetails, usePaths } from "@corelearn/api-client";
import type { PathDetail } from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { ProgressRing } from "@corelearn/ui/components/progress-ring";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { NoCoursesIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatDuration } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import { HomeError } from "@/features/home/home-error";

import { pathPercent, stepPercent } from "./path-progress";

function PathsSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2" aria-busy>
      {[0, 1, 2].map((card) => (
        <Skeleton key={card} className="h-36 w-full rounded-card" />
      ))}
    </div>
  );
}

/**
 * How far through the path someone is: the percentage in a ring, a short bar
 * for each course in order, and the same thing in words for anyone who does
 * not read rings. DECISIONS 275.
 */
function PathProgress({ detail }: { detail: PathDetail | undefined }) {
  if (!detail) {
    return <Skeleton className="h-10 w-full rounded-control" />;
  }

  const total = detail.steps.length;
  const percent = pathPercent(detail);
  const allDone = total > 0 && detail.completedCount === total;

  return (
    <div className="flex items-center gap-4">
      <span aria-hidden>
        <ProgressRing value={percent} size={60} strokeWidth={6} label="Path progress">
          <span className={cn("font-semibold", percent === 0 && "text-muted-foreground")}>
            {percent}%
          </span>
        </ProgressRing>
      </span>

      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
          <span className="font-medium">
            {allDone
              ? "Every course finished"
              : percent === 0
                ? "Not started yet"
                : `${String(detail.completedCount)} of ${String(total)} courses done`}
            <span className="sr-only"> · {percent}%</span>
          </span>
          {!allDone && detail.totalMinutesRemaining > 0 ? (
            <span className="text-muted-foreground">
              {formatDuration(detail.totalMinutesRemaining)} left
            </span>
          ) : null}
        </p>
        <div aria-hidden className="mt-2 flex gap-1">
          {detail.steps.map((step) => (
            <span
              key={step.course.id}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
            >
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${String(stepPercent(step))}%` }}
              />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Learning paths.
 *
 * The list stays deliberately thin — a path is only worth opening for its
 * journey, so the card says what it is, how many courses, and how far through
 * it you are; the step detail lives one click away rather than being
 * half-shown here.
 */
export function PathsList() {
  const paths = usePaths();
  // A path's progress comes with its journey. There are only ever a handful of
  // paths, so each card loads its own rather than the list growing a field.
  const details = usePathDetails((paths.data ?? []).map((path) => path.slug));

  if (paths.isPending) {
    return (
      <>
        <PageHeader
          title="Paths"
          description="Courses grouped into a route worth following."
        />
        <PathsSkeleton />
      </>
    );
  }

  if (paths.error) {
    return (
      <>
        <PageHeader title="Paths" />
        <HomeError
          error={paths.error}
          onRetry={() => void paths.refetch()}
          title="Paths could not load"
        />
      </>
    );
  }

  const items = paths.data ?? [];

  return (
    <>
      <PageHeader
        title="Paths"
        description="Courses grouped into a route worth following."
      />

      {items.length === 0 ? (
        <EmptyState
          illustration={<NoCoursesIllustration />}
          title="No paths yet"
          body="A path is a run of courses taken in order. When your organisation builds one, it will be here."
          action={
            <Button asChild>
              <Link href="/catalog">Browse the catalog</Link>
            </Button>
          }
        />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {items.map((path, index) => (
            <li key={path.id}>
              <Link
                href={`/paths/${path.slug}` as never}
                className="group flex h-full flex-col gap-3 rounded-card border border-border bg-card p-5 transition-colors duration-150 hover:border-input"
              >
                <span className="flex size-10 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
                  <PathIcon size={20} weight={ICON_WEIGHT} aria-hidden />
                </span>

                <h2 className="font-display text-lg group-hover:underline">
                  {path.title}
                </h2>
                <p className="text-pretty text-muted-foreground">{path.description}</p>

                <div className="pt-1">
                  {details[index]?.error ? null : (
                    <PathProgress detail={details[index]?.data} />
                  )}
                </div>

                <div className="mt-auto flex flex-wrap items-center gap-2 pt-2 text-sm text-muted-foreground">
                  <span>
                    {path.courseIds.length}{" "}
                    {path.courseIds.length === 1 ? "course" : "courses"}
                  </span>
                  {path.enforceOrder ? (
                    <Badge variant="outline">In order</Badge>
                  ) : (
                    <Badge variant="outline">Any order</Badge>
                  )}
                  {path.certificateTemplateId !== null ? (
                    <Badge variant="outline">
                      <SealCheck weight={ICON_WEIGHT} aria-hidden />
                      Certificate
                    </Badge>
                  ) : null}
                  <ArrowRight
                    size={16}
                    weight={ICON_WEIGHT}
                    aria-hidden
                    className="ml-auto text-primary-strong transition-transform duration-150 group-hover:translate-x-0.5"
                  />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
