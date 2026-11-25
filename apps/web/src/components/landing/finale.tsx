"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";

import { BrandMark } from "@corelearn/ui/components/brand";
import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { Magnetic } from "@/components/motion/magnetic";
import { EASE_OUT } from "@/lib/motion";
import { countInWords, formatDollars, peopleInWords, type Pricing } from "@/lib/pricing";
import { signUpUrl } from "@/lib/site";

const RESOLUTION = ["From", "opened", "and", "forgotten,", "to", "finished."];

/**
 * The story's last line, under the mark as it comes back together, whole.
 * The page dawns straight after it.
 */
export function Resolution() {
  return (
    <section
      data-stage
      aria-labelledby="resolution-heading"
      className="relative flex min-h-[115svh] items-end justify-center px-4 pb-[16svh] text-center sm:px-6"
    >
      <h2
        id="resolution-heading"
        className="max-w-4xl font-display text-[clamp(2.25rem,5.2vw,4.75rem)] leading-[1.02] tracking-[-0.03em] text-balance"
      >
        <span className="sr-only">{RESOLUTION.join(" ")}</span>
        <motion.span
          aria-hidden
          initial="hidden"
          whileInView="shown"
          viewport={{ once: true, amount: 0.6 }}
          variants={{ shown: { transition: { staggerChildren: 0.09 } } }}
        >
          {RESOLUTION.map((word, index) => (
            <span key={word}>
              {index > 0 ? " " : null}
              <span className="inline-block overflow-hidden pb-[0.12em] align-top">
                <motion.span
                  className={cn(
                    "inline-block",
                    index === RESOLUTION.length - 1 && "text-primary",
                  )}
                  variants={{
                    hidden: { y: "110%" },
                    shown: { y: 0, transition: { duration: 0.9, ease: EASE_OUT } },
                  }}
                >
                  {word}
                </motion.span>
              </span>
            </span>
          ))}
        </motion.span>
      </h2>
    </section>
  );
}

/** Seats drawn at most; past this the row stands for the free plan rather than counting it. */
const MOST_SEATS = 20;

/**
 * The close, in daylight: the mark lands, the free plan's seats fill in, and
 * the next one stays an outline because that is where paying starts. The
 * numbers are the ones staff set in the console (DECISIONS 258).
 */
export function Finale({ teamPriceCents, freeUpTo }: Pricing) {
  return (
    <section
      aria-labelledby="finale-heading"
      className="relative px-4 pt-10 pb-28 sm:px-6 sm:pb-36"
    >
      {/* Morning light. Left to spill up into the dawn above rather than clipped at the edge. */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-56 left-1/2 size-[56rem] max-w-[100vw] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--primary)_20%,transparent),transparent)]"
      />
      <div className="relative mx-auto flex max-w-3xl flex-col items-center text-center">
        <motion.div
          aria-hidden
          initial={{ opacity: 0, scale: 0.6, rotate: -30 }}
          whileInView={{ opacity: 1, scale: 1, rotate: 0 }}
          viewport={{ once: true, amount: 0.8 }}
          transition={{ type: "spring", stiffness: 140, damping: 14 }}
        >
          <BrandMark size={88} />
        </motion.div>
        <h2
          id="finale-heading"
          className="pt-8 font-display text-4xl text-balance sm:text-6xl"
        >
          Free until your team reaches {countInWords(freeUpTo)}.
        </h2>
        <p className="max-w-reading pt-5 text-lg text-pretty text-muted-foreground sm:text-xl">
          No card and nothing to install. Past {peopleInWords(freeUpTo)} it is{" "}
          {formatDollars(teamPriceCents)} per person a month, and you can stop at the end
          of any month.
        </p>

        <Seats free={Math.min(freeUpTo, MOST_SEATS)} />

        <div className="flex flex-wrap items-center justify-center gap-3 pt-10">
          <Magnetic>
            <Button size="lg" asChild className="group">
              <a href={signUpUrl}>
                Start free
                <ArrowRight
                  weight={ICON_WEIGHT}
                  aria-hidden
                  className="transition-transform duration-200 group-hover:translate-x-1"
                />
              </a>
            </Button>
          </Magnetic>
          <Button size="lg" variant="outline" asChild>
            <Link href="/pricing">See the pricing</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}

/**
 * The free seats filled and the next one outlined. Not gold: gold means "you
 * earned something" everywhere in CoreLearn, and the first seat you pay for is
 * not that.
 */
function Seats({ free }: { free: number }) {
  return (
    <motion.div
      aria-hidden
      className="flex flex-wrap items-center justify-center gap-2.5 pt-10"
      initial="empty"
      whileInView="full"
      viewport={{ once: true, amount: 0.8 }}
      variants={{ full: { transition: { staggerChildren: 0.08, delayChildren: 0.2 } } }}
    >
      {Array.from({ length: free + 1 }, (_, index) => {
        const paid = index === free;
        return (
          <motion.span
            key={index}
            className={cn(
              "size-5 rounded-full sm:size-6",
              paid ? "ml-2 border-2 border-foreground" : "bg-primary",
            )}
            variants={{
              empty: { scale: 0.3, opacity: 0.2 },
              full: {
                scale: 1,
                opacity: 1,
                transition: { type: "spring", stiffness: 500, damping: 16 },
              },
            }}
          />
        );
      })}
    </motion.div>
  );
}
