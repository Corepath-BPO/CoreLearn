import { cn } from "@corelearn/ui/lib/utils";

/**
 * Under a must-watch video or recording: how much has been watched, as a
 * share, and when Next opens. The share is rounded down, so it never reads as
 * enough a moment before it is. DECISIONS 273.
 */
export function WatchedLine({
  watched,
  required,
  durationSeconds,
  requiredPercent,
  noun,
  verb,
  className,
}: {
  /** Seconds watched without skipping. */
  watched: number;
  /** Seconds that have to be watched. */
  required: number;
  durationSeconds: number;
  requiredPercent: number | null;
  noun: "video" | "recording";
  verb: "Watched" | "Listened to";
  className?: string;
}) {
  const enough = watched >= required;
  const share =
    durationSeconds > 0
      ? Math.min(100, Math.floor((watched / durationSeconds) * 100))
      : 0;

  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-6 gap-y-1 text-[15px]",
        className,
      )}
    >
      <span className="text-muted-foreground">
        {verb} <span className="font-bold text-foreground tabular-nums">{share}%</span> of
        the {noun}
      </span>
      <span
        className={cn(
          "font-semibold",
          enough ? "text-primary-strong" : "text-warning-foreground",
        )}
      >
        {enough
          ? `Enough ${noun === "video" ? "watched" : "listened to"}: Next is open`
          : `Next opens at ${String(requiredPercent ?? 0)}%`}
      </span>
    </div>
  );
}
