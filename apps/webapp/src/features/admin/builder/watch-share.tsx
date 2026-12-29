"use client";

import { useState } from "react";
import { CaretDown, Check, Lock, LockOpen } from "@phosphor-icons/react/dist/ssr";

import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@corelearn/ui/components/popover";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

/** The shares offered by name; any other whole percentage is typed. */
const NAMED_SHARES: (number | null)[] = [null, 50, 90, 100];

/** Where a share someone starts to type begins. */
const FIRST_TYPED_SHARE = 75;

export type Media = "video" | "recording";

function verbOf(media: Media): string {
  return media === "video" ? "watched" : "heard";
}

/** What the pill says: when Next opens. */
export function shareLabel(value: number | null, media: Media): string {
  if (value === null) return "Next opens straight away";
  if (value === 100) return `Next opens once all of it is ${verbOf(media)}`;
  return `Next opens at ${String(value)}% ${verbOf(media)}`;
}

/** What learners are told under the video or recording. DECISIONS 269. */
export function learnerLine(value: number | null, media: Media): string {
  if (value === null) return "Next works straight away.";
  const share = value === 100 ? "all" : `${String(value)}%`;
  return `${media === "video" ? "Watch" : "Listen to"} ${share} of the ${media} to go on.`;
}

const OPTION_LABEL = new Map<number | null, string>([
  [null, "Straight away"],
  [50, "After half (50%)"],
  [90, "After nearly all (90%)"],
  [100, "After all of it"],
]);

/**
 * The chosen option at full contrast with a tick, not tinted: a tint on the
 * popover's dark background read as the one option that was unavailable.
 */
function choiceTone(checked: boolean): string {
  return checked
    ? "bg-primary-soft text-foreground ring-1 ring-primary/50 ring-inset"
    : "hover:bg-muted";
}

function ChosenMark({ checked }: { checked: boolean }) {
  return checked ? (
    <Check size={16} weight="bold" aria-hidden className="mt-0.5 shrink-0 text-primary" />
  ) : null;
}

/**
 * How much of a video or recording has to be played before Next opens, as a
 * pill on the part's header. DECISIONS 276.
 *
 * It was a field at the bottom of the block, worded "Before the lesson counts
 * as done", under everything else about the video. It is the one setting
 * learners feel most, so it sits on the part, says what it does in their
 * terms, and is changed in two clicks. The value is the block's own
 * `requiredPercent` (DECISIONS 269, 271).
 */
export function WatchShare({
  id,
  media,
  value,
  onChange,
  labelOf = shareLabel,
}: {
  id: string;
  media: Media;
  value: number | null;
  onChange: (value: number | null) => void;
  /** What the pill says. Today's editor says when Next opens. */
  labelOf?: (value: number | null, media: Media) => string;
}) {
  const [typing, setTyping] = useState(value !== null && !NAMED_SHARES.includes(value));
  const [draft, setDraft] = useState<string | null>(null);
  const own = value !== null && (typing || !NAMED_SHARES.includes(value));
  const locked = value !== null;
  const Icon = locked ? Lock : LockOpen;

  function pick(next: number | null, choosing: boolean) {
    setTyping(choosing);
    setDraft(null);
    onChange(next);
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm font-medium transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
            locked
              ? "border-warning-foreground/40 bg-warning-soft text-warning-foreground hover:bg-warning-soft/80"
              : "border-border bg-card hover:bg-muted",
          )}
        >
          <Icon size={15} weight={ICON_WEIGHT} aria-hidden />
          {labelOf(value, media)}
          <CaretDown size={12} weight="bold" aria-hidden className="opacity-70" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 space-y-3">
        <p id={`${id}-question`} className="text-sm font-medium">
          When can learners go on from this {media}?
        </p>
        <div role="radiogroup" aria-labelledby={`${id}-question`} className="space-y-1">
          {NAMED_SHARES.map((share) => {
            const checked = !own && value === share;
            return (
              <button
                key={String(share)}
                type="button"
                role="radio"
                aria-checked={checked}
                className={cn(
                  "flex w-full items-start gap-2 rounded-control px-3 py-2 text-left text-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  choiceTone(checked),
                )}
                onClick={() => {
                  pick(share, false);
                }}
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-medium">{OPTION_LABEL.get(share)}</span>
                  {share === null ? (
                    <span className="text-xs text-muted-foreground">
                      Learners can skip anywhere in it.
                    </span>
                  ) : null}
                </span>
                <ChosenMark checked={checked} />
              </button>
            );
          })}
          <button
            type="button"
            role="radio"
            aria-checked={own}
            className={cn(
              "flex w-full items-start gap-2 rounded-control px-3 py-2 text-left text-sm font-medium focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              choiceTone(own),
            )}
            onClick={() => {
              pick(value ?? FIRST_TYPED_SHARE, true);
            }}
          >
            <span className="flex-1">At a percentage I choose</span>
            <ChosenMark checked={own} />
          </button>
        </div>
        {own ? (
          <div className="flex items-center gap-2 px-3">
            <Label htmlFor={`${id}-percent`} className="text-sm">
              Percentage
            </Label>
            <Input
              id={`${id}-percent`}
              type="number"
              inputMode="numeric"
              min={1}
              max={100}
              step={1}
              value={draft ?? String(value)}
              className="h-8 w-20"
              onChange={(event) => {
                setDraft(event.target.value);
                const typed = Number(event.target.value);
                if (Number.isInteger(typed) && typed >= 1 && typed <= 100) {
                  onChange(typed);
                }
              }}
              onBlur={() => {
                setDraft(null);
              }}
            />
            <span aria-hidden className="text-sm text-muted-foreground">
              %
            </span>
          </div>
        ) : null}
        <p className="border-t border-border pt-3 text-sm text-pretty text-muted-foreground">
          {value === null
            ? "Learners can skip anywhere in it."
            : `Learners can go back, but cannot skip ahead until they have ${verbOf(media)} ${
                value === 100 ? "all" : `${String(value)}%`
              } of it.`}
        </p>
      </PopoverContent>
    </Popover>
  );
}
