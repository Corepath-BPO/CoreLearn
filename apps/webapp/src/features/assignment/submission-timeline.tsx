"use client";

import {
  ArrowUUpLeft,
  CheckCircle,
  PaperPlaneTilt,
} from "@phosphor-icons/react/dist/ssr";
import type { SubmissionEvent } from "@corelearn/contracts";

import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatRelativeDay } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

const ICONS = {
  SUBMITTED: PaperPlaneTilt,
  GRADED: CheckCircle,
  RETURNED: ArrowUUpLeft,
} as const;

const TITLES = {
  SUBMITTED: "You sent this in",
  GRADED: "Marked",
  RETURNED: "Sent back for another go",
} as const;

/** The marker is not the one who sent it in. DECISIONS 244. */
const MARKER_TITLES = { ...TITLES, SUBMITTED: "Handed in" } as const;

/**
 * The history of one submission.
 *
 * Read newest first, because after a resubmission the thing you want is what
 * was said last time, not the original hand-in. The connecting line is drawn
 * on the list rather than per row so it stops cleanly at the last marker
 * instead of trailing off the bottom.
 */
export function SubmissionTimeline({
  events,
  viewer = "learner",
}: {
  events: readonly SubmissionEvent[];
  /** Whose screen this is: the learner's own, or somebody marking it. */
  viewer?: "learner" | "marker";
}) {
  if (events.length === 0) return null;
  const titles = viewer === "marker" ? MARKER_TITLES : TITLES;
  const ordered = [...events].reverse();

  return (
    <section aria-labelledby="submission-history">
      <h3 id="submission-history" className="pb-3 font-medium">
        History
      </h3>
      <ol className="relative space-y-5 before:absolute before:top-3 before:bottom-3 before:left-[15px] before:w-px before:bg-border">
        {ordered.map((event, index) => {
          const Icon = ICONS[event.kind];
          const latest = index === 0;

          return (
            <li key={event.id} className="relative flex gap-4">
              <span
                aria-hidden
                className={cn(
                  "z-10 flex size-8 shrink-0 items-center justify-center rounded-full border",
                  event.kind === "RETURNED"
                    ? "border-warning-foreground/30 bg-warning-soft text-warning-foreground"
                    : latest
                      ? "border-primary bg-primary-soft text-primary-soft-foreground"
                      : "border-border bg-card text-muted-foreground",
                )}
              >
                <Icon size={16} weight={ICON_WEIGHT} />
              </span>

              <div className="min-w-0 flex-1 pt-1">
                <p className="font-medium">
                  {titles[event.kind]}
                  {event.grade !== null ? (
                    <span className="pl-2 font-normal">· {event.grade}%</span>
                  ) : null}
                </p>
                <p className="text-sm text-muted-foreground">
                  {event.actorName} · {formatRelativeDay(new Date(event.at))}
                </p>
                {event.note !== null ? (
                  <p className="max-w-reading pt-2 text-pretty">{event.note}</p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
