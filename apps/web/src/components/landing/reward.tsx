"use client";

import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useScroll,
  useSpring,
  useTransform,
} from "motion/react";
import { useRef, type PointerEvent } from "react";
import { Check, LinkSimple } from "@phosphor-icons/react/dist/ssr";

import { BrandMark } from "@corelearn/ui/components/brand";
import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { Reveal } from "@/components/motion/reveal";

/**
 * Chapter five: the reward. Behind the page the points gather into a gold
 * seal; in front of it a certificate rises out of the dark, tipping upright
 * as it comes, then leans toward the cursor with a foil sheen that follows
 * the light.
 */
export function Reward() {
  return (
    <section
      data-stage
      aria-labelledby="reward-heading"
      className="relative flex min-h-[110svh] flex-col items-center justify-center px-4 py-28 text-center sm:px-6"
    >
      <Reveal className="max-w-2xl">
        <h2
          id="reward-heading"
          className="font-display text-4xl text-balance sm:text-5xl"
        >
          A certificate anyone can check.
        </h2>
        <p className="mx-auto max-w-reading pt-5 text-lg text-pretty text-muted-foreground">
          Finish a course and the certificate is yours, with a link that proves it. A
          reminder arrives a month before it lapses, not after.
        </p>
      </Reveal>
      <RisingCertificate />
    </section>
  );
}

function RisingCertificate() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "center 0.55"],
  });
  const rise = useSpring(scrollYProgress, { stiffness: 120, damping: 24 });
  const tipX = useTransform(rise, [0, 1], [48, 0]);
  const y = useTransform(rise, [0, 1], [120, 0]);
  const scale = useTransform(rise, [0, 1], [0.86, 1]);

  // The lean toward the cursor, and the sheen's position, from 0 to 1 across the card.
  const pointerX = useMotionValue(0.5);
  const pointerY = useMotionValue(0.5);
  const leanX = useSpring(pointerX, { stiffness: 160, damping: 18 });
  const leanY = useSpring(pointerY, { stiffness: 160, damping: 18 });
  const rotateY = useTransform(leanX, [0, 1], [-10, 10]);
  const leanTip = useTransform(leanY, [0, 1], [8, -8]);
  const rotateX = useTransform(() => tipX.get() + leanTip.get());
  const sheenX = useTransform(leanX, (value) => `${String(value * 100)}%`);
  const sheenY = useTransform(leanY, (value) => `${String(value * 100)}%`);
  const sheen = useMotionTemplate`radial-gradient(60% 80% at ${sheenX} ${sheenY}, rgb(255 255 255 / 0.55), transparent 60%)`;

  function onMove(event: PointerEvent<HTMLDivElement>) {
    if (reduce || event.pointerType !== "mouse") return;
    const box = event.currentTarget.getBoundingClientRect();
    pointerX.set((event.clientX - box.left) / box.width);
    pointerY.set((event.clientY - box.top) / box.height);
  }

  function onLeave() {
    pointerX.set(0.5);
    pointerY.set(0.5);
  }

  return (
    <div ref={ref} aria-hidden className="w-full max-w-xl pt-16 perspective-[1400px]">
      <motion.div
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        style={reduce ? undefined : { rotateX, rotateY, y, scale }}
        className="relative overflow-hidden rounded-hero bg-foreground p-8 text-left text-background shadow-[0_50px_120px_-40px_color-mix(in_oklab,var(--reward)_55%,transparent)] sm:p-10"
      >
        <motion.div
          style={{ background: sheen }}
          className="pointer-events-none absolute inset-0 mix-blend-soft-light"
        />
        <div className="foil-edge pointer-events-none absolute inset-0 rounded-[inherit]" />

        <div className="relative flex items-center gap-3">
          <BrandMark size={28} />
          <span className="text-xs font-semibold tracking-[0.16em]">
            CERTIFICATE OF COMPLETION
          </span>
        </div>
        <p className="relative pt-8 font-display text-3xl sm:text-4xl">
          Fire safety basics
        </p>
        <p className="relative pt-6 text-sm opacity-75">Awarded to</p>
        <p className="relative font-display text-2xl">Ana Reyes</p>
        <div className="relative flex gap-10 pt-6 text-sm">
          <div>
            <p className="opacity-75">Issued</p>
            <p className="font-medium">14 Oct 2026</p>
          </div>
          <div>
            <p className="opacity-75">Valid to</p>
            <p className="font-medium">14 Oct 2027</p>
          </div>
        </div>
        <div className="relative mt-8 flex items-center gap-2 border-t border-background/15 pt-5 text-sm font-medium">
          <LinkSimple size={16} weight={ICON_WEIGHT} />
          corelearn.example/v/7F3K2Q
        </div>

        <span className="absolute top-8 right-8 flex size-16 items-center justify-center rounded-full bg-reward text-reward-foreground shadow-[0_10px_30px_-8px_color-mix(in_oklab,var(--reward)_80%,transparent)] sm:size-20">
          <Check size={34} weight="bold" />
        </span>
      </motion.div>
    </div>
  );
}
