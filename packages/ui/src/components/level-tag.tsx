import { courseLevelSteps } from "@corelearn/contracts";

import { cn } from "@corelearn/ui/lib/utils";

export type LevelTagProps = {
  /** The course's level as it is written: "Beginner", "Level 2", or an organisation's own. */
  level: string;
  /** `chip` sits in a row of chips; `overlay` sits on a cover image. */
  variant?: "chip" | "overlay";
  className?: string;
};

/** Three rising bars, the first one, two or three of them filled. */
const BARS = [
  { x: 1, y: 8, height: 5 },
  { x: 5.5, y: 5, height: 8 },
  { x: 10, y: 2, height: 11 },
] as const;

/**
 * How far along a course is meant for, as a learner sees it. DECISIONS 277.
 *
 * The bars say at a glance where a suggested level sits — Beginner and Level 1
 * fill one, Advanced and Level 3 all three. A level an organisation typed
 * itself shows its name alone: there is no telling where "Senior" sits, and
 * guessing would be worse than saying nothing. The words are what a screen
 * reader hears; the bars are decoration on top of them.
 */
export function LevelTag({ level, variant = "chip", className }: LevelTagProps) {
  const steps = courseLevelSteps(level);

  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1.5 rounded-full border border-border px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap text-foreground",
        variant === "overlay"
          ? "shadow-sm bg-background/90 backdrop-blur-sm"
          : "bg-muted",
        className,
      )}
    >
      {steps === null ? null : (
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className="shrink-0">
          {BARS.map((bar, index) => (
            <rect
              key={bar.x}
              x={bar.x}
              y={bar.y}
              width="3"
              height={bar.height}
              rx="1"
              className={index < steps ? "fill-primary" : "fill-muted-foreground/35"}
            />
          ))}
        </svg>
      )}
      <span className="sr-only">Level: </span>
      {level}
    </span>
  );
}
