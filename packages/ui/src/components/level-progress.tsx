import { cn } from "@corelearn/ui/lib/utils";
import { formatCount, toPercent } from "@corelearn/ui/lib/format";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";

export type LevelProgressProps = {
  level: number;
  levelName: string;
  points: number;
  /** Points at which this level started. */
  levelStartPoints: number;
  /** Points needed for the next level. Omit when this is the top level. */
  nextLevelPoints?: number;
  nextLevelName?: string;
  className?: string;
};

/** Level, name and the gap to the next one — stated in points, not percent. */
export function LevelProgress({
  level,
  levelName,
  points,
  levelStartPoints,
  nextLevelPoints,
  nextLevelName,
  className,
}: LevelProgressProps) {
  const atTop = nextLevelPoints === undefined;
  const earnedInLevel = Math.max(0, points - levelStartPoints);
  const span = atTop ? 0 : Math.max(1, nextLevelPoints - levelStartPoints);
  const percent = atTop ? 100 : toPercent(earnedInLevel, span);
  const remaining = atTop ? 0 : Math.max(0, nextLevelPoints - points);

  return (
    <div className={cn("w-full", className)}>
      <div className="flex items-baseline justify-between gap-4">
        <p className="font-display text-lg">
          Level {level} · {levelName}
        </p>
        <p className="text-sm text-muted-foreground tabular-nums">
          {formatCount(points)} points
        </p>
      </div>

      <ProgressBar
        className="mt-3"
        value={percent}
        tone="reward"
        label={`Progress to level ${String(level + 1)}`}
      />

      <p className="mt-2 text-sm text-muted-foreground">
        {atTop
          ? "Top level reached. Nice work."
          : `${formatCount(remaining)} points to ${nextLevelName ?? `level ${String(level + 1)}`}`}
      </p>
    </div>
  );
}
