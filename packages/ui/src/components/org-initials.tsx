"use client";

import type { CSSProperties } from "react";
import { cn } from "@corelearn/ui/lib/utils";

/**
 * The first letter of each of the first two words, or the first two letters
 * of a single-word name.
 *
 * Slicing the first two characters instead turns "Northwind Group" into "NO",
 * which looks like a truncation rather than a monogram — and is how the
 * sign-in screen had it before this was shared.
 */
export function initialsOf(name: string): string {
  const [first = "", second] = name.trim().split(/\s+/).filter(Boolean);
  if (first.length === 0) return "?";
  if (second === undefined) return first.slice(0, 2).toUpperCase();
  return (first[0] ?? "").toUpperCase() + (second[0] ?? "").toUpperCase();
}

/**
 * Two letters in the organisation's own colour, for when it has no logo.
 *
 * The obvious alternative is to keep showing the CoreLearn mark, and it is
 * wrong: our mark beside their name is two identities in one header, and the
 * one it flatters is not theirs. Initials belong to them, take the brand
 * colour, and read as a deliberate placeholder rather than a missing image.
 *
 * Always decorative. It appears next to the name it is made of, and spelling
 * "NG" out to somebody listening tells them nothing the next word does not.
 */
export function OrgInitials({
  name,
  size = 32,
  className,
}: {
  name: string;
  size?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      style={{ "--initials-size": `${String(size)}px` } as CSSProperties}
      className={cn(
        "flex size-[var(--initials-size)] shrink-0 items-center justify-center rounded-control bg-primary font-display font-semibold text-primary-foreground",
        className,
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
