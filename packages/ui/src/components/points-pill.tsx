import { Sparkle } from "@phosphor-icons/react/dist/ssr";

import { cn } from "@corelearn/ui/lib/utils";
import { ICON_WEIGHT_ACTIVE } from "@corelearn/ui/lib/icon";
import { formatCount } from "@corelearn/ui/lib/format";

export type PointsPillProps = {
  points: number;
  /** Renders as "+25" — for the moment points are awarded. */
  delta?: boolean;
  size?: "sm" | "default";
  className?: string;
};

/**
 * Points, always in the reward colour.
 *
 * Gold is reserved for things you earned; green means progress. Keeping them
 * apart is what stops a reward from looking like another progress bar.
 */
export function PointsPill({
  points,
  delta = false,
  size = "default",
  className,
}: PointsPillProps) {
  const text = delta ? `+${formatCount(points)}` : formatCount(points);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full bg-reward font-semibold text-reward-foreground tabular-nums",
        size === "sm" ? "px-2 py-0.5 text-xs" : "px-2.5 py-1 text-sm",
        className,
      )}
    >
      <Sparkle size={size === "sm" ? 12 : 14} weight={ICON_WEIGHT_ACTIVE} aria-hidden />
      {text}
      <span className="sr-only"> points</span>
    </span>
  );
}
