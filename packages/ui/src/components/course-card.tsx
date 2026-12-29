import type { ReactNode } from "react";
import { PlayCircle } from "@phosphor-icons/react/dist/ssr";

import { cn } from "@corelearn/ui/lib/utils";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatDuration, formatTimeLeft } from "@corelearn/ui/lib/format";
import { DueBadge } from "@corelearn/ui/components/due-badge";
import { LevelTag } from "@corelearn/ui/components/level-tag";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";

export type CourseCardCourse = {
  readonly title: string;
  readonly category?: string;
  /** Shown as a tag on the cover of the `grid` card. DECISIONS 277. */
  readonly level?: string | null;
  readonly coverImageUrl?: string;
  /** 0-100. */
  readonly progressPercent?: number;
  readonly minutesRemaining?: number;
  readonly totalMinutes?: number;
  readonly due?: Date | null;
  readonly completed?: boolean;
  /** The exact lesson to resume, shown only on the hero variant. */
  readonly nextUnitTitle?: string;
};

export type CourseCardProps = {
  course: CourseCardCourse;
  /**
   * `hero` is the one loud card on learner home. `grid` is the catalog tile.
   * `row` is the dense list item used in My learning and admin pickers.
   */
  variant?: "hero" | "grid" | "row";
  /** The primary action. Usually a Button with asChild wrapping a Link. */
  action?: ReactNode;
  /** Wraps the whole card, for list rows that are entirely clickable. */
  className?: string;
  now?: Date;
};

/** Cover art is optional; this keeps the shape without shipping a placeholder image. */
function CoverFallback({ title, className }: { title: string; className?: string }) {
  const initials = title
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div
      className={cn(
        "flex items-center justify-center bg-primary-soft font-display text-primary-soft-foreground",
        className,
      )}
      aria-hidden
    >
      <span className="text-2xl">{initials}</span>
    </div>
  );
}

/**
 * The course card, in the three shapes the product needs.
 *
 * Cover art uses a plain <img>: packages/ui has no framework dependency, so it
 * cannot reach for next/image. The apps swap in an optimised image through the
 * card's slots when the real screens land in M4.
 *
 * `hero` is where the brief says to spend boldness: it is the Continue card on
 * learner home, it names the exact next lesson, and it says how long that
 * lesson will take. Everything around it stays quiet, which is what makes it
 * read as the obvious next thing to do.
 */
export function CourseCard({
  course,
  variant = "grid",
  action,
  className,
  now,
}: CourseCardProps) {
  const {
    title,
    category,
    coverImageUrl,
    progressPercent = 0,
    minutesRemaining,
    totalMinutes,
    due = null,
    completed = false,
    nextUnitTitle,
  } = course;

  if (variant === "hero") {
    return (
      <article
        className={cn(
          "overflow-hidden rounded-hero border border-border bg-card shadow-raised",
          "sm:flex sm:items-stretch",
          className,
        )}
      >
        {coverImageUrl ? (
          <img
            src={coverImageUrl}
            alt=""
            className="h-40 w-full object-cover sm:h-auto sm:w-56 sm:shrink-0"
          />
        ) : (
          <CoverFallback
            title={title}
            className="h-40 w-full sm:h-auto sm:w-56 sm:shrink-0"
          />
        )}

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-5 p-6">
          <div className="min-w-0">
            {category ? (
              <p className="text-sm font-medium text-primary-strong">{category}</p>
            ) : null}
            <h2 className="mt-1 font-display text-2xl text-balance">{title}</h2>

            {nextUnitTitle ? (
              <p className="mt-3 text-base text-muted-foreground">
                Next up: <span className="text-foreground">{nextUnitTitle}</span>
                {minutesRemaining !== undefined ? (
                  <>
                    {" · "}
                    <span className="tabular-nums">
                      {formatTimeLeft(minutesRemaining)}
                    </span>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col gap-4">
            <ProgressBar
              value={progressPercent}
              label={`${title} progress`}
              showPercent
              {...(minutesRemaining !== undefined ? { minutesRemaining } : {})}
            />
            <div className="flex flex-wrap items-center gap-3">
              {action ?? null}
              <DueBadge due={due} completed={completed} {...(now ? { now } : {})} />
            </div>
          </div>
        </div>
      </article>
    );
  }

  if (variant === "row") {
    return (
      <article
        className={cn(
          "flex items-center gap-4 rounded-card border border-border bg-card p-3 transition-colors duration-150 hover:bg-muted",
          className,
        )}
      >
        {coverImageUrl ? (
          <img
            src={coverImageUrl}
            alt=""
            className="size-12 shrink-0 rounded-control object-cover"
          />
        ) : (
          <CoverFallback title={title} className="size-12 shrink-0 rounded-control" />
        )}

        <div className="min-w-0 flex-1">
          {/* Two lines on a phone, so the name is never cut to a few letters. */}
          <p className="line-clamp-2 font-medium sm:line-clamp-1">
            {title}
          </p>
          {/* On a phone the badge goes under the title, not beside it. */}
          <DueBadge
            due={due}
            completed={completed}
            className="mt-1 w-fit sm:hidden"
            {...(now ? { now } : {})}
          />
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {progressPercent > 0 || completed ? (
              <span className="font-semibold text-primary-strong tabular-nums">
                {completed ? 100 : Math.round(progressPercent)}%
              </span>
            ) : null}
            {minutesRemaining !== undefined ? (
              <span className="tabular-nums">{formatTimeLeft(minutesRemaining)}</span>
            ) : totalMinutes !== undefined ? (
              <span className="tabular-nums">{formatDuration(totalMinutes)}</span>
            ) : null}
            {category ? <span>{category}</span> : null}
          </div>
        </div>

        <DueBadge
          due={due}
          completed={completed}
          className="hidden shrink-0 sm:inline-flex"
          {...(now ? { now } : {})}
        />
        {action ? <div className="shrink-0">{action}</div> : null}
      </article>
    );
  }

  return (
    <article
      className={cn(
        "flex flex-col overflow-hidden rounded-card border border-border bg-card transition-colors duration-150 hover:border-input",
        className,
      )}
    >
      <div className="relative">
        {coverImageUrl ? (
          <img src={coverImageUrl} alt="" className="h-32 w-full object-cover" />
        ) : (
          <CoverFallback title={title} className="h-32 w-full" />
        )}
        {course.level ? (
          <LevelTag
            level={course.level}
            variant="overlay"
            className="absolute top-2.5 left-2.5"
          />
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="min-w-0 flex-1">
          {category ? (
            <p className="text-xs font-medium text-primary-strong">{category}</p>
          ) : null}
          <h3 className="mt-1 font-medium text-pretty">{title}</h3>
          <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">
            {totalMinutes !== undefined ? formatDuration(totalMinutes) : null}
          </p>
        </div>

        {/* Any course someone is on shows how far along they are, 0% included;
            a catalog tile has no percentage to give and shows none. */}
        {course.progressPercent !== undefined || completed ? (
          <ProgressBar
            size="sm"
            value={completed ? 100 : progressPercent}
            label={`${title} progress`}
            showPercent
            {...(minutesRemaining !== undefined ? { minutesRemaining } : {})}
          />
        ) : null}

        <div className="flex items-center justify-between gap-2">
          <DueBadge due={due} completed={completed} {...(now ? { now } : {})} />
          {action ?? (
            <span className="inline-flex items-center gap-1 text-sm font-medium text-primary-strong">
              <PlayCircle size={16} weight={ICON_WEIGHT} aria-hidden />
              {progressPercent > 0 ? "Continue" : "Start"}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
