import { differenceInCalendarDays, format, isSameWeek } from "date-fns";

/**
 * Time and date phrasing.
 *
 * CoreLearn talks in time, not percentages: "12 min left" beats "68% complete"
 * because a learner can decide whether to start it. Due dates are written the
 * way a person would say them out loud.
 */

/** 8 -> "8 min", 95 -> "1 hr 35 min", 120 -> "2 hr". */
export function formatDuration(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  if (safe < 60) return `${String(safe)} min`;

  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  return rest === 0 ? `${String(hours)} hr` : `${String(hours)} hr ${String(rest)} min`;
}

/** 8 -> "8 min left". Zero reads as done rather than "0 min left". */
export function formatTimeLeft(minutes: number): string {
  if (minutes <= 0) return "Finished";
  return `${formatDuration(minutes)} left`;
}

/** (1, "person", "people") -> "1 person"; (3, "course") -> "3 courses". */
export function formatQuantity(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** 1 -> "1 lesson", 3 -> "3 lessons". */
export function formatUnitCount(count: number): string {
  return `${String(count)} ${count === 1 ? "lesson" : "lessons"}`;
}

/** How far a learner is from the certificate, in lessons rather than percent. */
export function formatLessonsToCertificate(remaining: number): string {
  if (remaining <= 0) return "Certificate ready";
  return `${formatUnitCount(remaining)} to your certificate`;
}

export type DueTone = "none" | "on-track" | "due-soon" | "overdue";

export type DueInfo = {
  /** Short label for a badge: "Due Friday", "Overdue by 2 days". */
  readonly label: string;
  /** Drives colour *and* icon — colour is never the only signal. */
  readonly tone: DueTone;
  /** Negative once the date has passed. */
  readonly daysRemaining: number;
};

/**
 * Turns a due date into the words and the urgency state together, so a screen
 * cannot show "Due Friday" in the overdue colour by accident.
 *
 * `now` is injectable so this is testable without freezing the clock.
 */
export function describeDueDate(due: Date | null, now: Date = new Date()): DueInfo {
  if (!due)
    return {
      label: "No due date",
      tone: "none",
      daysRemaining: Number.POSITIVE_INFINITY,
    };

  const days = differenceInCalendarDays(due, now);

  if (days < 0) {
    const overdueBy = Math.abs(days);
    return {
      label:
        overdueBy === 1 ? "Overdue by 1 day" : `Overdue by ${String(overdueBy)} days`,
      tone: "overdue",
      daysRemaining: days,
    };
  }

  if (days === 0) return { label: "Due today", tone: "due-soon", daysRemaining: 0 };
  if (days === 1) return { label: "Due tomorrow", tone: "due-soon", daysRemaining: 1 };

  // Inside the current week people think in weekday names, not dates.
  // Compared against `now` rather than date-fns' isThisWeek, which always uses
  // the system clock and would ignore the injected date.
  if (isSameWeek(due, now, { weekStartsOn: 1 })) {
    return { label: `Due ${format(due, "EEEE")}`, tone: "due-soon", daysRemaining: days };
  }

  if (days <= 7) {
    return {
      label: `Due in ${String(days)} days`,
      tone: "due-soon",
      daysRemaining: days,
    };
  }

  return { label: `Due ${format(due, "d MMM")}`, tone: "on-track", daysRemaining: days };
}

/** "2 days ago", "Yesterday", "Today" — for activity timelines. */
export function formatRelativeDay(date: Date, now: Date = new Date()): string {
  const days = differenceInCalendarDays(now, date);

  if (days === 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days > 0 && days <= 6) return `${String(days)} days ago`;
  return format(date, "d MMM yyyy");
}

/**
 * "14 March 2026" — the long form, for documents rather than lists.
 *
 * A certificate is a record someone may read a year later in another country,
 * so the month is spelled out: 03/04 is two different days depending on where
 * the reader learned to write dates.
 */
export function formatLongDate(date: Date): string {
  return format(date, "d MMMM yyyy");
}

/** "14 Mar 2026" — the short form, for badges and table cells. */
export function formatShortDate(date: Date): string {
  return format(date, "d MMM yyyy");
}

/** Whole calendar days from `now` until `date`. Negative once it has passed. */
export function daysUntil(date: Date, now: Date = new Date()): number {
  return differenceInCalendarDays(date, now);
}

/** Whole percent, clamped. Used for aria values, rarely shown as text. */
export function toPercent(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((value / total) * 100)));
}

/** 1280 -> "1,280". Paired with tabular numerals so columns line up. */
export function formatCount(value: number): string {
  return new Intl.NumberFormat("en-GB").format(value);
}
