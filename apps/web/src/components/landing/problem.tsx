"use client";

import {
  motion,
  useMotionValueEvent,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useRef, useState } from "react";
import { ArrowRight, Certificate, DeviceMobile } from "@phosphor-icons/react/dist/ssr";

import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { Reveal } from "@/components/motion/reveal";
import { useMediaQuery } from "@/lib/use-media-query";

import { PhoneFrame, ScrubbedPhone } from "./phone/scrubbed-phone";

const BEATS: { icon: PhosphorIcon; title: string; body: string }[] = [
  {
    icon: DeviceMobile,
    title: "Time, not percentages",
    body: "“12 min left” is a decision someone can make on a break. “68% complete” is a sum they have to do first.",
  },
  {
    icon: ArrowRight,
    title: "One obvious next thing",
    body: "Home has exactly one loud card, and it names the lesson. Never a grid of twelve equally weighted options.",
  },
  {
    icon: Certificate,
    title: "Something to show for it",
    body: "A certificate with a link anyone can check, and a reminder before it lapses rather than after.",
  },
];

/**
 * Chapter two: the turn. Behind the page, the twelve unfinished rings pull
 * into one path; in front, a learner's phone plays the three ideas that make
 * people come back, frame by frame as you scroll, while the card for the one
 * playing lights up.
 *
 * Pinned for three screens on a wide one. On a phone nothing pins: the video
 * scrubs as the phone passes and the cards read normally.
 */
export function Problem() {
  const section = useRef<HTMLElement>(null);
  const phone = useRef<HTMLDivElement>(null);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const reduce = useReducedMotion();

  const { scrollYProgress: pinned } = useScroll({
    target: section,
    offset: ["start start", "end end"],
  });
  const { scrollYProgress: passing } = useScroll({
    target: phone,
    offset: ["start 0.9", "end 0.3"],
  });
  const progress = isDesktop ? pinned : passing;

  const [active, setActive] = useState(0);
  useMotionValueEvent(pinned, "change", (value) => {
    setActive(Math.min(BEATS.length - 1, Math.floor(value * BEATS.length)));
  });

  // The phone turns slowly in 3D as the story plays.
  const rotateY = useTransform(pinned, [0, 0.5, 1], [-18, 0, 14]);
  const rotateX = useTransform(pinned, [0, 1], [8, -6]);
  const still = reduce || !isDesktop;

  return (
    <section
      ref={section}
      data-stage
      aria-labelledby="path-heading"
      className="relative lg:motion-safe:h-[300vh]"
    >
      <div className="lg:flex lg:h-svh lg:items-center lg:motion-safe:sticky lg:motion-safe:top-0">
        <div className="mx-auto grid w-full max-w-7xl gap-12 px-4 py-24 sm:px-6 lg:grid-cols-[1fr_auto] lg:gap-x-24 lg:gap-y-8 lg:py-0">
          <Reveal className="lg:col-start-1 lg:row-start-1 lg:self-end">
            <h2
              id="path-heading"
              className="font-display text-4xl text-balance sm:text-5xl"
            >
              So we built it the other way round.
            </h2>
            <p className="max-w-reading pt-5 text-lg text-pretty text-muted-foreground">
              Every screen tells a learner how long is left and exactly what to do next.
            </p>
          </Reveal>

          <div
            ref={phone}
            aria-hidden
            className="relative mx-auto w-[min(300px,78vw)] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:w-[min(330px,calc((100svh-7rem)*0.4865))] lg:self-center"
            style={{ perspective: 1400 }}
          >
            <div className="absolute -inset-16 rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--primary)_28%,transparent),transparent)] blur-2xl" />
            <motion.div
              style={{ rotateY: still ? 0 : rotateY, rotateX: still ? 0 : rotateX }}
            >
              <PhoneFrame>
                <ScrubbedPhone
                  key={isDesktop ? "pinned" : "passing"}
                  progress={progress}
                  reduce={reduce}
                />
              </PhoneFrame>
            </motion.div>
          </div>

          <ol className="grid gap-3 lg:col-start-1 lg:row-start-2 lg:self-start">
            {BEATS.map((beat, index) => (
              <BeatCard
                key={beat.title}
                beat={beat}
                index={index}
                active={active === index}
                progress={pinned}
              />
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

/**
 * One idea. On a wide screen the one playing is lifted and outlined in green
 * and the others step back by losing their colour, not their contrast, so
 * every card stays readable whichever one is playing.
 */
function BeatCard({
  beat,
  index,
  active,
  progress,
}: {
  beat: (typeof BEATS)[number];
  index: number;
  active: boolean;
  progress: MotionValue<number>;
}) {
  // How far through this idea the story is, for the bar along the bottom.
  const fill = useTransform(progress, (value) =>
    Math.min(1, Math.max(0, value * BEATS.length - index)),
  );
  const Icon = beat.icon;

  return (
    <li
      data-active={active}
      className={cn(
        "relative overflow-hidden rounded-hero border border-border bg-card/55 p-5 backdrop-blur-md",
        "transition-[translate,border-color,box-shadow,background-color] duration-500",
        "lg:data-[active=true]:translate-x-3 lg:data-[active=true]:border-primary/70 lg:data-[active=true]:bg-card/85",
        "lg:data-[active=true]:shadow-[0_20px_60px_-30px_color-mix(in_oklab,var(--primary)_60%,transparent)]",
      )}
    >
      <div className="flex gap-4">
        <span
          aria-hidden
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary transition-colors duration-500",
            "lg:in-data-[active=false]:bg-muted lg:in-data-[active=false]:text-muted-foreground",
          )}
        >
          <Icon size={20} weight={ICON_WEIGHT} />
        </span>
        <div>
          <h3 className="font-display text-lg">{beat.title}</h3>
          <p className="pt-1 text-pretty text-muted-foreground">{beat.body}</p>
        </div>
      </div>
      <motion.span
        aria-hidden
        style={{ scaleX: fill }}
        className="absolute inset-x-0 bottom-0 hidden h-[3px] origin-left bg-primary lg:block"
      />
    </li>
  );
}
