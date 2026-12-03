import { cn } from "@corelearn/ui/lib/utils";
import { formatTimeLeft, formatUnitCount } from "@corelearn/ui/lib/format";

export type ProgressBarProps = {
  /** 0-100. */
  value: number;
  /** Accessible name, e.g. "Workplace Safety Essentials progress". */
  label: string;
  /** Minutes remaining. Shown as "12 min left" — the framing the brief asks for. */
  minutesRemaining?: number;
  /** Lessons remaining, used when minutes are not known. */
  unitsRemaining?: number;
  size?: "sm" | "default";
  tone?: "primary" | "reward";
  /**
   * The percentage, large, above the bar, with what is left beside it. On
   * every learner card that shows a course's or a path's progress.
   */
  showPercent?: boolean;
  className?: string;
};

/**
 * A progress bar that refuses to be percentage-only.
 *
 * Section 8.6 of the brief lists bare percentages as a generic tell, and they
 * are genuinely less useful on their own: "12 min left" tells a learner
 * whether they can finish before their next meeting. Learners asked to see the
 * percentage too, so `showPercent` puts it beside what is left — never in
 * place of it (DECISIONS 275). The percentage is always the aria value.
 */
export function ProgressBar({
  value,
  label,
  minutesRemaining,
  unitsRemaining,
  size = "default",
  tone = "primary",
  showPercent = false,
  className,
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value));

  const caption =
    minutesRemaining !== undefined
      ? formatTimeLeft(minutesRemaining)
      : unitsRemaining !== undefined
        ? clamped >= 100
          ? "Finished"
          : `${formatUnitCount(unitsRemaining)} left`
        : null;

  const percent = Math.round(clamped);

  return (
    <div className={cn("w-full", className)}>
      {showPercent ? (
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span
            className={cn(
              "font-display font-bold tabular-nums",
              size === "sm" ? "text-lg" : "text-[22px]",
              percent === 0
                ? "text-muted-foreground"
                : tone === "primary"
                  ? "text-primary-strong"
                  : "text-foreground",
            )}
          >
            {percent}%
          </span>
          {caption ? (
            <span className="text-[13px] text-muted-foreground tabular-nums">
              {caption}
            </span>
          ) : null}
        </div>
      ) : null}
      <div
        className={cn(
          "w-full overflow-hidden rounded-full bg-muted",
          size === "sm" ? "h-1.5" : "h-2",
        )}
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label}
      >
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-250 ease-out-quick",
            tone === "primary" ? "bg-primary" : "bg-reward",
          )}
          style={{ width: `${String(clamped)}%` }}
        />
      </div>

      {caption && !showPercent ? (
        <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">{caption}</p>
      ) : null}
    </div>
  );
}
