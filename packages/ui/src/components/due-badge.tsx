import {
  CalendarBlank,
  CheckCircle,
  Clock,
  Warning,
} from "@phosphor-icons/react/dist/ssr";

import { cn } from "@corelearn/ui/lib/utils";
import { describeDueDate, type DueTone } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

export type DueBadgeProps = {
  due: Date | null;
  /** Injectable clock, so stories and tests are not time-dependent. */
  now?: Date;
  /** Completed work shows as done regardless of the date it was due. */
  completed?: boolean;
  className?: string;
};

const TONE_STYLES: Record<DueTone | "done", string> = {
  done: "bg-primary-soft text-primary-soft-foreground",
  "on-track": "bg-muted text-muted-foreground",
  "due-soon": "bg-warning-soft text-warning-foreground",
  overdue: "bg-destructive text-destructive-foreground",
  none: "bg-muted text-muted-foreground",
};

const TONE_ICONS: Record<DueTone | "done", PhosphorIcon> = {
  done: CheckCircle,
  "on-track": CalendarBlank,
  "due-soon": Clock,
  overdue: Warning,
  none: CalendarBlank,
};

/**
 * Due date with its urgency state.
 *
 * Every tone carries an icon and a word as well as a colour, so the state
 * survives greyscale printing and colour blindness — colour is never the only
 * signal. The label and the tone are derived together in `describeDueDate`,
 * which makes it impossible to show "Due Friday" in the overdue style.
 */
export function DueBadge({ due, now, completed = false, className }: DueBadgeProps) {
  const info = describeDueDate(due, now);
  const tone = completed ? "done" : info.tone;
  const label = completed ? "Completed" : info.label;
  const Icon = TONE_ICONS[tone];

  if (!completed && info.tone === "none") return null;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium",
        TONE_STYLES[tone],
        className,
      )}
    >
      <Icon size={14} weight={ICON_WEIGHT} aria-hidden />
      {label}
    </span>
  );
}
