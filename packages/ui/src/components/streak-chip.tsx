import { Fire, Snowflake } from "@phosphor-icons/react/dist/ssr";

import { cn } from "@corelearn/ui/lib/utils";
import { ICON_WEIGHT, ICON_WEIGHT_ACTIVE } from "@corelearn/ui/lib/icon";

export type StreakChipProps = {
  /** Consecutive *weeks*, not days — see the note below. */
  weeks: number;
  /** A freeze covers one missed week without breaking the streak. */
  freezeAvailable?: boolean;
  size?: "sm" | "default";
  className?: string;
};

/**
 * Weekly learning streak.
 *
 * Weeks rather than days is deliberate and comes from the brief: a daily
 * streak punishes people for taking a weekend off, which is the wrong
 * incentive for workplace training. The freeze does the same job for a busy
 * week.
 */
export function StreakChip({
  weeks,
  freezeAvailable = false,
  size = "default",
  className,
}: StreakChipProps) {
  if (weeks <= 0) {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full bg-muted text-muted-foreground",
          size === "sm" ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-sm",
          className,
        )}
      >
        <Fire size={size === "sm" ? 12 : 14} weight={ICON_WEIGHT} aria-hidden />
        Start a streak
      </span>
    );
  }

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-reward font-semibold text-reward-foreground",
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-sm",
        className,
      )}
    >
      <Fire size={size === "sm" ? 12 : 14} weight={ICON_WEIGHT_ACTIVE} aria-hidden />
      <span className="tabular-nums">{weeks}</span>
      <span>{weeks === 1 ? "week" : "weeks"}</span>
      {freezeAvailable ? (
        <Snowflake
          size={size === "sm" ? 12 : 14}
          weight={ICON_WEIGHT_ACTIVE}
          aria-label="Streak freeze available"
        />
      ) : null}
    </span>
  );
}
