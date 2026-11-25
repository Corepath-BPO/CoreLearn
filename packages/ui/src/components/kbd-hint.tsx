"use client";

import { useAppleKeyboard } from "@corelearn/ui/hooks/use-apple-keyboard";
import { cn } from "@corelearn/ui/lib/utils";

export type KbdHintProps = {
  /**
   * e.g. ["Mod", "K"] or ["?"]. Rendered as separate keycaps. "Mod" is the
   * platform's shortcut key: ⌘ on a Mac, Ctrl everywhere else.
   */
  keys: readonly string[];
  size?: "sm" | "default";
  className?: string;
};

/** Platform-correct symbol for the modifier keys people actually recognise. */
const SYMBOLS: Record<string, string> = {
  Cmd: "⌘",
  Meta: "⌘",
  Shift: "⇧",
  Alt: "⌥",
  Option: "⌥",
  Enter: "↵",
  Escape: "Esc",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
};

/**
 * A keyboard shortcut hint.
 *
 * Uses real <kbd> elements so the shortcut is announced as keys rather than
 * as loose punctuation, and so it stays meaningful when styles do not load.
 */
export function KbdHint({ keys, size = "default", className }: KbdHintProps) {
  const apple = useAppleKeyboard();

  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      {keys.map((key, index) => (
        <kbd
          key={`${key}-${String(index)}`}
          className={cn(
            "inline-flex items-center justify-center rounded-control border border-border bg-muted font-sans font-medium text-muted-foreground",
            size === "sm"
              ? "min-w-5 px-1 py-0.5 text-[0.625rem]"
              : "min-w-6 px-1.5 py-0.5 text-xs",
          )}
        >
          {key === "Mod" ? (apple ? "⌘" : "Ctrl") : (SYMBOLS[key] ?? key)}
        </kbd>
      ))}
    </span>
  );
}
