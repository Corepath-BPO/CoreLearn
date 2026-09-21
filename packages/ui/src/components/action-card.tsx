import type { ReactNode } from "react";

import { cn } from "@corelearn/ui/lib/utils";
import { formatCount } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

export type ActionCardTone = "neutral" | "attention" | "urgent";

export type ActionCardProps = {
  /** The number that makes this worth looking at. */
  count: number;
  /** What the number is: "learners overdue", "submissions to grade". */
  label: string;
  /** The button that does something about it. */
  action: ReactNode;
  icon?: PhosphorIcon;
  tone?: ActionCardTone;
  className?: string;
};

const TONE_STYLES: Record<ActionCardTone, { card: string; badge: string }> = {
  neutral: { card: "border-border", badge: "bg-muted text-muted-foreground" },
  attention: {
    card: "border-warning-foreground/25",
    badge: "bg-warning-soft text-warning-foreground",
  },
  urgent: {
    card: "border-destructive/35",
    badge: "bg-destructive text-destructive-foreground",
  },
};

/**
 * The admin dashboard card that leads straight to an action.
 *
 * The brief's rule for reports: "12 people overdue on Workplace Safety" with a
 * "Send reminder" button next to it. A count with no action is just a number.
 */
export function ActionCard({
  count,
  label,
  action,
  icon: Icon,
  tone = "neutral",
  className,
}: ActionCardProps) {
  const styles = TONE_STYLES[tone];

  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-4 rounded-card border bg-card p-5",
        styles.card,
        className,
      )}
    >
      <div className="flex items-start gap-3">
        {Icon ? (
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-control",
              styles.badge,
            )}
          >
            <Icon size={18} weight={ICON_WEIGHT} aria-hidden />
          </span>
        ) : null}

        <div className="min-w-0">
          <p className="font-display text-3xl leading-none tabular-nums">
            {formatCount(count)}
          </p>
          <p className="mt-1.5 text-sm text-pretty text-muted-foreground">{label}</p>
        </div>
      </div>

      <div>{action}</div>
    </div>
  );
}
