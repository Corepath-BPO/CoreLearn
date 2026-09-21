import type { ReactNode } from "react";

import { cn } from "@corelearn/ui/lib/utils";

export type ProgressRingProps = {
  /** 0-100. */
  value: number;
  /** Outer diameter in px. */
  size?: number;
  strokeWidth?: number;
  /** Shown in the middle. Keep it to a couple of characters. */
  children?: ReactNode;
  /** Screen-reader description, e.g. "Workplace Safety progress". */
  label: string;
  tone?: "primary" | "reward";
  className?: string;
};

/**
 * A progress ring. Used for the weekly goal and for compact course progress.
 *
 * The ring is decorative on its own — it always carries either a label in the
 * middle or an accessible name, so progress is never conveyed by the arc alone.
 */
export function ProgressRing({
  value,
  size = 56,
  strokeWidth = 5,
  children,
  label,
  tone = "primary",
  className,
}: ProgressRingProps) {
  const clamped = Math.min(100, Math.max(0, value));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center",
        className,
      )}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn(
            "transition-[stroke-dashoffset] duration-250 ease-out-quick",
            tone === "primary" ? "stroke-primary" : "stroke-reward",
          )}
        />
      </svg>

      {children ? (
        <span className="absolute inset-0 flex items-center justify-center text-sm font-medium tabular-nums">
          {children}
        </span>
      ) : null}
    </div>
  );
}
