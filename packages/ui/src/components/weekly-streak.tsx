import { cn } from "@corelearn/ui/lib/utils";

export type WeekState = "met" | "missed" | "frozen" | "current" | "upcoming";

export type WeeklyStreakProps = {
  /** Oldest first. Usually the last 8-12 weeks. */
  weeks: readonly { readonly label: string; readonly state: WeekState }[];
  className?: string;
};

const STATE_STYLES: Record<WeekState, string> = {
  met: "bg-reward",
  missed: "bg-muted",
  frozen: "bg-info-soft ring-1 ring-info-foreground/30",
  current: "bg-primary",
  upcoming: "bg-muted/60",
};

const STATE_LABELS: Record<WeekState, string> = {
  met: "goal met",
  missed: "missed",
  frozen: "streak freeze used",
  current: "in progress",
  upcoming: "upcoming",
};

/**
 * The run of weeks behind a streak.
 *
 * Rendered as a list rather than a row of divs so a screen reader can walk it,
 * and each week says its state in words — the colour is a summary, not the
 * information.
 */
export function WeeklyStreak({ weeks, className }: WeeklyStreakProps) {
  return (
    <ul className={cn("flex items-end gap-1.5", className)}>
      {weeks.map((week, index) => (
        <li
          key={`${week.label}-${String(index)}`}
          className="flex flex-col items-center gap-1.5"
        >
          <span
            className={cn(
              "block w-5 rounded-full transition-[height] duration-200 ease-out-quick",
              week.state === "met" || week.state === "current" ? "h-8" : "h-4",
              STATE_STYLES[week.state],
            )}
          />
          <span className="text-[0.625rem] text-muted-foreground">{week.label}</span>
          <span className="sr-only">
            {week.label}: {STATE_LABELS[week.state]}
          </span>
        </li>
      ))}
    </ul>
  );
}
