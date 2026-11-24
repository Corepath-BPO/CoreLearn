"use client";

import { motion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef } from "react";
import { CalendarX, Clock, Warning } from "@phosphor-icons/react/dist/ssr";

import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { ScrubText } from "@/components/motion/scrub-text";
import { useMediaQuery } from "@/lib/use-media-query";

const ABANDONED: {
  course: string;
  value: number;
  status: string;
  icon: PhosphorIcon;
  place: string;
  speed: number;
}[] = [
  {
    course: "Fire safety basics",
    value: 68,
    status: "Last opened 41 days ago",
    icon: Clock,
    place: "right-0 top-[2%]",
    speed: 1,
  },
  {
    course: "Manual handling",
    value: 23,
    status: "Module 3 of 12",
    icon: Clock,
    place: "right-[13rem] top-[34%]",
    speed: 0.55,
  },
  {
    course: "Data protection",
    value: 51,
    status: "Was due last Friday",
    icon: Warning,
    place: "right-[2rem] top-[58%]",
    speed: 1.35,
  },
  {
    course: "Working at height",
    value: 12,
    status: "Not opened since March",
    icon: CalendarX,
    place: "right-[12rem] top-[86%]",
    speed: 0.8,
  },
];

/**
 * Chapter one: the problem, read at the pace you scroll. The passage lights
 * up word by word while courses people gave up on drift past at different
 * depths. Behind it, the mark has come apart into twelve unfinished rings.
 *
 * Pinned on a wide screen; on a phone the words light as the passage passes.
 */
export function Forgotten() {
  const ref = useRef<HTMLElement>(null);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const { scrollYProgress: pinned } = useScroll({
    target: ref,
    offset: ["start start", "end end"],
  });
  const { scrollYProgress: passing } = useScroll({
    target: ref,
    offset: ["start 0.8", "end 0.45"],
  });
  const progress = isDesktop ? pinned : passing;

  return (
    <section
      ref={ref}
      id="story"
      data-stage
      aria-labelledby="forgotten-heading"
      className="relative scroll-mt-0 lg:motion-safe:h-[220vh]"
    >
      <div className="lg:flex lg:h-svh lg:items-center lg:overflow-hidden lg:motion-safe:sticky lg:motion-safe:top-0">
        <div className="relative mx-auto w-full max-w-7xl px-4 py-24 sm:px-6 lg:py-0">
          <h2
            id="forgotten-heading"
            className="pb-8 text-sm font-medium text-primary-strong"
          >
            Why training goes unfinished
          </h2>
          <ScrubText
            progress={progress}
            className="max-w-3xl font-display text-[clamp(1.85rem,3.6vw,3.25rem)] leading-[1.12] tracking-[-0.02em] text-balance lg:max-w-[min(42rem,calc(100%-29rem))]"
            text="Most training is opened, skimmed and *forgotten.* Nobody abandons a course because it was too short. They abandon it because they *couldn’t tell how much was left,* and never found a good moment to come back."
          />

          <div
            aria-hidden
            className="pointer-events-none absolute inset-y-0 right-4 hidden w-[30rem] perspective-[1400px] lg:block xl:right-6"
          >
            {ABANDONED.map((card, index) => (
              <AbandonedCard
                key={card.course}
                card={card}
                index={index}
                progress={progress}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function AbandonedCard({
  card,
  index,
  progress,
}: {
  card: (typeof ABANDONED)[number];
  index: number;
  progress: MotionValue<number>;
}) {
  const reduce = useReducedMotion();
  const travel = 260 * card.speed;
  const y = useTransform(progress, [0, 1], [travel, -travel]);
  const rotateZ = useTransform(
    progress,
    [0, 1],
    [index % 2 ? 5 : -5, index % 2 ? -3 : 3],
  );
  const rotateY = useTransform(progress, [0, 1], [-18, 12]);
  const Icon = card.icon;

  return (
    <motion.div
      style={reduce ? undefined : { y, rotateZ, rotateY, translateZ: card.speed * 60 }}
      className={cn(
        "absolute w-60 rounded-card border border-border bg-card/60 p-4 shadow-overlay backdrop-blur-md",
        card.place,
      )}
    >
      <p className="font-display text-base">{card.course}</p>
      <ProgressBar
        value={card.value}
        label={`${card.course}, ${String(card.value)}% complete`}
        size="sm"
        className="pt-3"
      />
      <p className="flex items-center gap-1.5 pt-3 text-xs text-muted-foreground">
        <Icon size={14} weight={ICON_WEIGHT} />
        {card.status}
      </p>
    </motion.div>
  );
}
