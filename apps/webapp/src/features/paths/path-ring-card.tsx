"use client";

import Link from "next/link";
import type { PathDetail } from "@corelearn/contracts";

import { ProgressRing } from "@corelearn/ui/components/progress-ring";
import { cn } from "@corelearn/ui/lib/utils";

import { pathPercent, stepPercent } from "./path-progress";

/**
 * A path as My learning shows it: the percentage in a large ring, a short bar
 * for each course in order, and how many are finished. DECISIONS 275.
 *
 * The ring is drawn for the eye only; the percentage is said once, in words,
 * so the link's name is not read out with the same number twice.
 */
export function PathRingCard({ path }: { path: PathDetail }) {
  const total = path.steps.length;
  const percent = pathPercent(path);

  return (
    <Link
      href={`/paths/${path.slug}` as never}
      className="group flex h-full items-center gap-5 rounded-card border border-border bg-card p-5 transition-colors duration-150 hover:border-input sm:gap-6"
    >
      <span aria-hidden>
        <ProgressRing value={percent} size={96} strokeWidth={9} label="Path progress">
          <span
            className={cn(
              "font-display text-[22px] font-bold",
              percent === 0 && "text-muted-foreground",
            )}
          >
            {percent}%
          </span>
        </ProgressRing>
      </span>

      <span className="flex min-w-0 flex-1 flex-col gap-2.5">
        <span className="flex flex-col gap-0.5">
          <span className="text-xs font-semibold text-muted-foreground">
            Learning path · {total} {total === 1 ? "course" : "courses"}
          </span>
          <span className="font-display text-xl font-semibold text-balance group-hover:underline">
            {path.title}
          </span>
        </span>
        <span aria-hidden className="flex gap-1">
          {path.steps.map((step) => (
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
        </span>
        <span className="text-sm text-muted-foreground">
          {path.completedCount} of {total} courses finished
          <span className="sr-only"> · {percent}% done</span>
        </span>
      </span>
    </Link>
  );
}
