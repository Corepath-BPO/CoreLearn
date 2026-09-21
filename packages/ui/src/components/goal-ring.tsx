import { cn } from "@corelearn/ui/lib/utils";
import { formatDuration, toPercent } from "@corelearn/ui/lib/format";
import { ProgressRing } from "@corelearn/ui/components/progress-ring";

export type GoalRingProps = {
  /** Minutes learned so far this week. */
  minutesDone: number;
  /** The weekly goal, in minutes. */
  minutesGoal: number;
  className?: string;
};

/**
 * The "This week" goal ring on learner home.
 *
 * Reads as time, not percentage, and says something different once the goal is
 * met so hitting it actually feels like an event.
 */
export function GoalRing({ minutesDone, minutesGoal, className }: GoalRingProps) {
  const percent = toPercent(minutesDone, minutesGoal);
  const met = minutesDone >= minutesGoal && minutesGoal > 0;
  const remaining = Math.max(0, minutesGoal - minutesDone);

  return (
    <div className={cn("flex items-center gap-4", className)}>
      <ProgressRing
        value={percent}
        size={68}
        strokeWidth={6}
        tone={met ? "reward" : "primary"}
        label={`Weekly goal: ${formatDuration(minutesDone)} of ${formatDuration(minutesGoal)}`}
      >
        <span className={cn("text-sm font-semibold", met && "text-reward-foreground")}>
          {met ? "Done" : `${String(percent)}%`}
        </span>
      </ProgressRing>

      <div className="min-w-0">
        <p className="font-display text-lg leading-tight">
          {met ? "Goal met" : formatDuration(remaining)}
        </p>
        <p className="mt-0.5 text-sm text-muted-foreground">
          {met
            ? `${formatDuration(minutesDone)} learned this week`
            : `to this week's ${formatDuration(minutesGoal)} goal`}
        </p>
      </div>
    </div>
  );
}
