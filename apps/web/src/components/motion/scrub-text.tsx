"use client";

import { motion, useMotionTemplate, useTransform, type MotionValue } from "motion/react";

import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";

/**
 * A passage that lights up word by word as `progress` runs from 0 to 1, so
 * the reader's scrolling is the reading pace.
 *
 * Words wrapped in `*asterisks*` light up in the brand green rather than the
 * text colour. Unlit words are the muted text colour, not faded-out text, so
 * the passage is readable — and passes contrast — before anyone scrolls.
 */
export function ScrubText({
  text,
  progress,
  className,
}: {
  text: string;
  progress: MotionValue<number>;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const words = tokenise(text);

  return (
    <p className={className}>
      {words.map(({ word, brand }, index) => {
        const start = (index / words.length) * 0.85;
        return (
          <span key={`${String(index)}-${word}`}>
            {index > 0 ? " " : null}
            <Word
              word={word}
              progress={progress}
              range={[start, start + 0.15]}
              tone={brand ? "brand" : "text"}
              still={reduce}
            />
          </span>
        );
      })}
    </p>
  );
}

/** Splits the passage into words, marking those inside `*…*`. */
function tokenise(text: string): { word: string; brand: boolean }[] {
  let inside = false;
  return text.split(" ").map((raw) => {
    if (raw.startsWith("*")) inside = true;
    const brand = inside;
    if (/\*[.,]?$/.test(raw)) inside = false;
    return { word: raw.replaceAll("*", ""), brand };
  });
}

function Word({
  word,
  progress,
  range,
  tone,
  still,
}: {
  word: string;
  progress: MotionValue<number>;
  range: [number, number];
  tone: "brand" | "text";
  still: boolean;
}) {
  const lit = useTransform(progress, range, [0, 100]);
  const target = tone === "brand" ? "var(--primary)" : "var(--foreground)";
  const color = useMotionTemplate`color-mix(in oklab, var(--muted-foreground), ${target} ${lit}%)`;
  const glow = useTransform(lit, [0, 100], [0, tone === "brand" ? 18 : 0]);
  const textShadow = useMotionTemplate`0 0 ${glow}px color-mix(in oklab, var(--primary) 55%, transparent)`;

  return (
    <motion.span
      style={{ color: still ? target : color, textShadow: still ? "none" : textShadow }}
    >
      {word}
    </motion.span>
  );
}
