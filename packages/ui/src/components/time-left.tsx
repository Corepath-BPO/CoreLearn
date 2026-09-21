import { Clock } from "@phosphor-icons/react/dist/ssr";

import { cn } from "@corelearn/ui/lib/utils";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatLessonsToCertificate, formatTimeLeft } from "@corelearn/ui/lib/format";

export type TimeLeftProps = {
  minutes: number;
  /** When set, adds "N lessons to your certificate" underneath. */
  lessonsToCertificate?: number;
  showIcon?: boolean;
  size?: "sm" | "default";
  className?: string;
};

/**
 * "12 min left", the phrase the learner side is built around.
 *
 * Rendered in a <time> element so it picks up tabular numerals from the base
 * layer and the digits do not jitter as the number ticks down.
 */
export function TimeLeft({
  minutes,
  lessonsToCertificate,
  showIcon = true,
  size = "default",
  className,
}: TimeLeftProps) {
  return (
    <span className={cn("inline-flex flex-col gap-0.5", className)}>
      <span
        className={cn(
          "inline-flex items-center gap-1.5 font-medium",
          size === "sm" ? "text-xs" : "text-sm",
        )}
      >
        {showIcon ? (
          <Clock size={size === "sm" ? 14 : 16} weight={ICON_WEIGHT} aria-hidden />
        ) : null}
        <time>{formatTimeLeft(minutes)}</time>
      </span>

      {lessonsToCertificate !== undefined ? (
        <span className="text-xs text-muted-foreground">
          {formatLessonsToCertificate(lessonsToCertificate)}
        </span>
      ) : null}
    </span>
  );
}
