"use client";

import {
  motion,
  useMotionValue,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useEffect, useRef, type ReactNode } from "react";
import { ChartLineUp, Stack, UsersThree } from "@phosphor-icons/react/dist/ssr";

import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

import { Reveal } from "@/components/motion/reveal";
import { useMediaQuery } from "@/lib/use-media-query";

import { GroupEnrol, LessonOutline, TeamProgress } from "./previews";

const STEPS: { icon: PhosphorIcon; title: string; body: string; preview: ReactNode }[] = [
  {
    icon: Stack,
    title: "Build the course",
    body: "Sections and lessons, dragged into the order you want. A checklist tells you what is missing before you publish.",
    preview: <LessonOutline />,
  },
  {
    icon: UsersThree,
    title: "Enrol your team",
    body: "Put people in a group and everyone who joins it is enrolled. Set a due date once and it follows each person from the day they are added.",
    preview: <GroupEnrol />,
  },
  {
    icon: ChartLineUp,
    title: "See who is on track",
    body: "Completion by course and by person, who is overdue, and what is waiting to be marked. Export it when somebody asks for the numbers.",
    preview: <TeamProgress />,
  },
];

/** The share of the pinned scroll spent travelling; the rest is a pause at each end. */
const TRAVEL: [number, number] = [0.06, 0.94];

/**
 * Chapter three: how it works, as three cards passing in front of you. On a
 * wide screen the section pins and scrolling down slides the row sideways,
 * each card turning to face you as it reaches the middle. Behind them the
 * path has become three rings, one per step.
 *
 * On a phone, or with reduced motion, the cards simply stack.
 */
export function Steps() {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLOListElement>(null);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const reduce = useReducedMotion();
  const pan = isDesktop && !reduce;

  const { scrollYProgress } = useScroll({
    target: section,
    offset: ["start start", "end end"],
  });
  const along = useTransform(scrollYProgress, TRAVEL, [0, 1]);

  // How far the row has to slide to bring its last card to the middle.
  const distance = useMotionValue(0);
  useEffect(() => {
    const row = track.current;
    if (!row) return;
    const observer = new ResizeObserver(() => {
      distance.set(Math.max(0, row.scrollWidth - row.clientWidth));
    });
    observer.observe(row);
    return () => {
      observer.disconnect();
    };
  }, [distance]);
  const x = useTransform(() => -along.get() * distance.get());

  return (
    <section
      ref={section}
      data-stage
      aria-labelledby="steps-heading"
      className="relative lg:motion-safe:h-[280vh]"
    >
      <div className="lg:motion-safe:sticky lg:motion-safe:top-0 lg:motion-safe:flex lg:motion-safe:h-svh lg:motion-safe:flex-col lg:motion-safe:justify-center lg:motion-safe:overflow-hidden">
        <Reveal className="mx-auto w-full max-w-7xl px-4 pt-24 pb-12 sm:px-6 lg:motion-safe:pt-0">
          <h2
            id="steps-heading"
            className="max-w-2xl font-display text-4xl text-balance sm:text-5xl"
          >
            Three steps, in the order you’d take them.
          </h2>
        </Reveal>

        <motion.ol
          ref={track}
          style={pan ? { x } : undefined}
          className="mx-auto grid max-w-7xl gap-5 px-4 pb-24 sm:px-6 lg:grid-cols-3 lg:motion-safe:mx-0 lg:motion-safe:flex lg:motion-safe:max-w-none lg:motion-safe:gap-10 lg:motion-safe:px-[max(1.5rem,calc((100vw-80rem)/2+1.5rem))] lg:motion-safe:pb-0 lg:motion-safe:perspective-[1600px]"
        >
          {STEPS.map((step, index) => (
            <StepCard
              key={step.title}
              step={step}
              index={index}
              along={along}
              pan={pan}
            />
          ))}
          {/* Room for the last card to reach the middle of the window. */}
          <li
            aria-hidden
            className="hidden shrink-0 lg:motion-safe:block lg:motion-safe:w-[calc(50vw-22rem)]"
          />
        </motion.ol>
      </div>
    </section>
  );
}

function StepCard({
  step,
  index,
  along,
  pan,
}: {
  step: (typeof STEPS)[number];
  index: number;
  along: MotionValue<number>;
  pan: boolean;
}) {
  // Where along the slide this card passes through the middle.
  const centre = index / (STEPS.length - 1);
  const around = [centre - 0.5, centre, centre + 0.5];
  const rotateY = useTransform(along, around, [26, 0, -26]);
  const scale = useTransform(along, around, [0.88, 1, 0.88]);
  const z = useTransform(along, around, [-120, 0, -120]);
  const Icon = step.icon;

  return (
    <motion.li
      style={pan ? { rotateY, scale, z } : undefined}
      className="relative flex shrink-0 flex-col gap-8 overflow-hidden rounded-hero border border-border bg-card/70 p-7 backdrop-blur-md lg:motion-safe:w-[44rem] lg:motion-safe:flex-row lg:motion-safe:items-center lg:motion-safe:p-10"
    >
      <div className="lg:motion-safe:w-[17rem] lg:motion-safe:shrink-0">
        <span
          aria-hidden
          className="flex size-12 items-center justify-center rounded-full bg-primary-soft text-primary shadow-[0_0_30px_-6px_color-mix(in_oklab,var(--primary)_60%,transparent)]"
        >
          <Icon size={24} weight={ICON_WEIGHT} />
        </span>
        <h3 className="pt-6 font-display text-2xl sm:text-3xl">
          <span className="sr-only">Step {index + 1}: </span>
          {step.title}
        </h3>
        <p className="pt-3 text-pretty text-muted-foreground">{step.body}</p>
      </div>
      <div className="flex-1 rounded-card border border-border bg-background/60 p-4 sm:p-5">
        {step.preview}
      </div>
    </motion.li>
  );
}
