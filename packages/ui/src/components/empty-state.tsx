import type { ReactNode } from "react";

import { cn } from "@corelearn/ui/lib/utils";

export type EmptyStateProps = {
  /** Slot for a spot illustration. Keep to the one illustration family. */
  illustration?: ReactNode;
  title: string;
  /** One or two sentences. Say what goes here and why it is empty. */
  body?: string;
  /** The next action. An empty state without one is a dead end. */
  action?: ReactNode;
  secondaryAction?: ReactNode;
  size?: "sm" | "default";
  className?: string;
};

/**
 * Empty state.
 *
 * The brief's rule: empty states invite action. "No courses assigned yet.
 * Browse the catalog to start learning." — not "Nothing here".
 */
export function EmptyState({
  illustration,
  title,
  body,
  action,
  secondaryAction,
  size = "default",
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        size === "sm" ? "gap-3 px-4 py-8" : "gap-4 px-6 py-14",
        className,
      )}
    >
      {illustration ? <div aria-hidden>{illustration}</div> : null}

      <div className="max-w-sm">
        <p className={cn("font-display", size === "sm" ? "text-lg" : "text-xl")}>
          {title}
        </p>
        {body ? (
          <p className="mt-2 text-sm text-pretty text-muted-foreground">{body}</p>
        ) : null}
      </div>

      {(action ?? secondaryAction) ? (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-3">
          {action}
          {secondaryAction}
        </div>
      ) : null}
    </div>
  );
}
