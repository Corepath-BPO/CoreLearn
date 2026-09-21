"use client";

import { useId, useRef } from "react";

import { cn } from "@corelearn/ui/lib/utils";

export type SegmentedControlOption<TValue extends string> = {
  readonly value: TValue;
  readonly label: string;
  readonly count?: number;
};

export type SegmentedControlProps<TValue extends string> = {
  options: readonly SegmentedControlOption<TValue>[];
  value: TValue;
  onValueChange: (value: TValue) => void;
  /** Describes the whole group, e.g. "Filter by status". */
  label: string;
  size?: "sm" | "default";
  className?: string;
};

/**
 * A segmented control for small, mutually exclusive choices — list/grid,
 * week/month/all time, in progress/not started/completed.
 *
 * Built as a real radiogroup with roving focus: arrow keys move between
 * segments and only the selected one is a tab stop, which is what the WAI-ARIA
 * pattern expects and what keyboard users will try.
 */
export function SegmentedControl<TValue extends string>({
  options,
  value,
  onValueChange,
  label,
  size = "default",
  className,
}: SegmentedControlProps<TValue>) {
  const groupId = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function focusAt(index: number) {
    const target = (index + options.length) % options.length;
    const option = options[target];
    if (!option) return;
    onValueChange(option.value);
    refs.current[target]?.focus();
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        focusAt(index + 1);
        break;
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        focusAt(index - 1);
        break;
      case "Home":
        event.preventDefault();
        focusAt(0);
        break;
      case "End":
        event.preventDefault();
        focusAt(options.length - 1);
        break;
      default:
        break;
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "inline-flex items-center gap-1 rounded-control border border-border bg-muted p-1",
        className,
      )}
    >
      {options.map((option, index) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            id={`${groupId}-${option.value}`}
            ref={(node) => {
              refs.current[index] = node;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => {
              onValueChange(option.value);
            }}
            onKeyDown={(event) => {
              onKeyDown(event, index);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-control font-medium transition-colors duration-150 ease-out-quick",
              size === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-sm",
              selected
                ? "bg-card text-foreground shadow-raised"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
            {option.count !== undefined ? (
              <span
                className={cn(
                  "tabular-nums",
                  selected ? "text-muted-foreground" : "text-muted-foreground/80",
                )}
              >
                {option.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
