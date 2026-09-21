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
  className?: string;
};

/**
 * A progress bar that refuses to be percentage-only.
 *
 * Section 8.6 of the brief lists bare percentages as a generic tell, and they
 * are genuinely less useful: "12 min left" tells a learner whether they can
 * finish before their next meeting. The percentage stays in the aria value for
 * assistive tech, where it is the conventional thing to expose.
 */
export function ProgressBar({
  value,
  label,
  minutesRemaining,
  unitsRemaining,
  size = "default",
  tone = "primary",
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

  return (
    <div className={cn("w-full", className)}>
      <div
        className={cn(
          "w-full overflow-hidden rounded-full bg-muted",
          size === "sm" ? "h-1.5" : "h-2",
        )}
        role="progressbar"
        aria-valuenow={Math.round(clamped)}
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

      {caption ? (
        <p className="mt-1.5 text-xs text-muted-foreground tabular-nums">{caption}</p>
      ) : null}
    </div>
  );
}
