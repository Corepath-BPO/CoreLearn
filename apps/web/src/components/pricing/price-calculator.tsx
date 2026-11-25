"use client";

import { AnimatePresence, motion, useSpring, useTransform } from "motion/react";
import { useEffect, useId, useState } from "react";

import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";
import { cn } from "@corelearn/ui/lib/utils";

import { countInWords, formatDollars, type Pricing } from "@/lib/pricing";

/** Dots drawn before the rest collapse into a count. */
const DOTS = 60;
const PRESETS = [8, 40, 150] as const;
/** The slider's end, unless the free plan reaches past it. */
const MOST_PEOPLE = 200;

/**
 * What it would cost: drag the slider to your team's size and the month's
 * bill counts up or down to match, one dot per person. Up to the free limit it
 * is the free plan; one more, and everyone is on Team. The prices are the ones
 * staff set in the console (DECISIONS 258), in US cents, before sales tax.
 */
export function PriceCalculator({ teamPriceCents, freeUpTo }: Pricing) {
  const id = useId();
  const reduce = useReducedMotion();
  const [people, setPeople] = useState(40);
  const free = people <= freeUpTo;
  const monthly = free ? 0 : people * teamPriceCents;
  // A price with cents shows cents throughout, so the count-up does not jump
  // from whole dollars to "$49.50" as it lands.
  const withCents = teamPriceCents % 100 !== 0;

  const bill = useSpring(monthly, { stiffness: 110, damping: 20 });
  useEffect(() => {
    if (reduce) bill.jump(monthly);
    else bill.set(monthly);
  }, [bill, monthly, reduce]);
  const shown = useTransform(bill, (value) =>
    formatDollars(
      withCents ? Math.round(value) : Math.round(value / 100) * 100,
      withCents,
    ),
  );

  return (
    <div
      data-tone={free ? "teal" : "leaf"}
      className="relative overflow-hidden rounded-hero bg-card/80 p-6 shadow-overlay backdrop-blur-md sm:p-8"
    >
      <span aria-hidden className="conic-ring" />
      <div aria-hidden className="tone-wash pointer-events-none absolute inset-0" />
      <div className="relative">
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor={id} className="font-medium">
            How many people?
          </label>
          <span className="font-display text-2xl tabular-nums">{people}</span>
        </div>
        <input
          id={id}
          type="range"
          min={1}
          max={Math.max(MOST_PEOPLE, freeUpTo * 2)}
          step={1}
          value={people}
          aria-valuetext={`${String(people)} ${people === 1 ? "person" : "people"}`}
          onChange={(event) => {
            setPeople(Number(event.target.value));
          }}
          className="mt-4 h-2 w-full cursor-pointer accent-(--tone)"
        />
        <div className="flex flex-wrap gap-2 pt-4">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setPeople(preset);
              }}
              aria-pressed={people === preset}
              className={cn(
                "rounded-full border px-3 py-1 text-sm transition-colors duration-200",
                people === preset
                  ? "tone-chip border-transparent font-medium"
                  : "border-border text-muted-foreground hover:text-foreground",
              )}
            >
              {preset} people
            </button>
          ))}
        </div>

        <div aria-hidden className="flex min-h-28 flex-wrap content-start gap-1.5 pt-6">
          <AnimatePresence initial={false}>
            {Array.from({ length: Math.min(people, DOTS) }, (_, index) => (
              <motion.span
                key={index}
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ type: "spring", stiffness: 500, damping: 22 }}
                className="tone-fill size-3 rounded-full"
              />
            ))}
          </AnimatePresence>
          {people > DOTS ? (
            <span className="pl-1 text-xs leading-3 text-muted-foreground tabular-nums">
              +{people - DOTS}
            </span>
          ) : null}
        </div>

        <div className="mt-6 flex flex-wrap items-end justify-between gap-4 border-t border-border pt-6">
          <div>
            <p className="tone-text text-sm font-medium">
              {free ? "Free plan" : "Team plan"}
            </p>
            {/* The count-up is for the eye; assistive tech gets the settled figure, once. */}
            <motion.p aria-hidden className="font-display text-5xl tabular-nums">
              {shown}
            </motion.p>
            <output htmlFor={id} aria-live="polite" className="sr-only">
              {`${formatDollars(monthly)} a month on the ${free ? "Free" : "Team"} plan`}
            </output>
            <p className="pt-1 text-sm text-muted-foreground">
              a month, before sales tax
            </p>
          </div>
          <p className="max-w-[15rem] text-sm text-pretty text-muted-foreground">
            {free
              ? `Up to ${countInWords(freeUpTo)} ${freeUpTo === 1 ? "person" : "people"} is free, for as long as you like.`
              : `${String(people)} people at ${formatDollars(teamPriceCents)} each. Stop at the end of any month.`}
          </p>
        </div>
      </div>
    </div>
  );
}
