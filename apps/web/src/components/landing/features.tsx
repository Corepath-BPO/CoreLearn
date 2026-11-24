"use client";

import { motion, useScroll, useTransform } from "motion/react";
import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { ArrowRight } from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";
import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { Reveal, Stagger, StaggerItem } from "@/components/motion/reveal";
import { SpotlightCard } from "@/components/motion/spotlight-card";

import { PhoneFrame, PhoneScreen } from "./phone/scrubbed-phone";
import {
  CertificateMini,
  GroupEnrol,
  LessonKinds,
  QuizPreview,
  ReportBars,
} from "./previews";

/**
 * Chapter four: what is in it. Six tiles of different sizes, each showing its
 * feature working rather than describing it, rise out of the field of points
 * one after another; each lights up under the cursor.
 */
export function Features() {
  return (
    <section
      data-stage
      aria-labelledby="features-heading"
      className="relative px-4 py-28 sm:px-6 sm:py-36"
    >
      <div className="mx-auto max-w-7xl">
        <Reveal className="max-w-3xl pb-14">
          <h2
            id="features-heading"
            className="font-display text-4xl text-balance sm:text-5xl"
          >
            Everything a training programme needs, and nothing it doesn’t.
          </h2>
          <p className="max-w-reading pt-5 text-lg text-pretty text-muted-foreground">
            No feature you have to be trained to use, and no module you pay for and never
            turn on.
          </p>
        </Reveal>

        <Stagger as="ul" className="grid gap-4 lg:grid-cols-3">
          <Tile
            className="lg:col-span-2"
            tint
            title="Seven kinds of lesson"
            body="Video with a searchable transcript, reading, PDFs, audio, embedded pages, quizzes, and assignments people hand in."
          >
            <LessonKinds />
          </Tile>
          <Tile
            className="lg:row-span-2"
            title="Built for a phone first"
            body="The people you most need to reach are rarely at a desk, so every learner screen is designed at phone width first."
          >
            <FloatingPhone />
          </Tile>
          <Tile
            title="Quizzes worth taking"
            body="Seven question types, and a retry of only the ones you missed, so a second attempt is not a punishment."
          >
            <QuizPreview />
          </Tile>
          <Tile
            title="Groups that enrol"
            body="Put someone in Field Engineers and they get the safety course, with no one remembering to add them."
          >
            <GroupEnrol />
          </Tile>
          <Tile
            title="Certificates that verify"
            body="Every one has a public link showing the name, the course and the dates, and nothing else."
          >
            <CertificateMini />
          </Tile>
          <Tile
            className="lg:col-span-2"
            tint
            title="Reporting you can hand over"
            body="Completion by course and by person, over the period you pick, exported as a CSV that opens properly in Excel."
          >
            <ReportBars />
          </Tile>
        </Stagger>

        <Reveal className="pt-10" delay={0.1}>
          <Button
            variant="outline"
            size="lg"
            asChild
            className="group bg-background/40 backdrop-blur"
          >
            <Link href="/features">
              All the details
              <ArrowRight
                weight={ICON_WEIGHT}
                aria-hidden
                className="transition-transform duration-200 group-hover:translate-x-1"
              />
            </Link>
          </Button>
        </Reveal>
      </div>
    </section>
  );
}

function Tile({
  title,
  body,
  children,
  className,
  tint = false,
}: {
  title: string;
  body: string;
  children: ReactNode;
  className?: string;
  /** A wash of brand green behind the tile, so the grid is not six of the same. */
  tint?: boolean;
}) {
  return (
    <StaggerItem as="li" className={cn("h-full", className)}>
      <SpotlightCard
        className={cn(
          "flex flex-col gap-6 p-6 sm:p-8",
          tint &&
            "bg-[radial-gradient(120%_120%_at_0%_0%,color-mix(in_oklab,var(--primary)_16%,transparent),transparent_60%)]",
        )}
      >
        <div>
          <h3 className="font-display text-xl sm:text-2xl">{title}</h3>
          <p className="max-w-reading pt-2 text-pretty text-muted-foreground">{body}</p>
        </div>
        <div className="mt-auto">{children}</div>
      </SpotlightCard>
    </StaggerItem>
  );
}

/** A phone resting on its "Up next" screen, tipping as the tile passes. */
function FloatingPhone() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const rotateX = useTransform(scrollYProgress, [0, 1], [18, -12]);
  const rotateZ = useTransform(scrollYProgress, [0, 1], [-6, 4]);
  const y = useTransform(scrollYProgress, [0, 1], [40, -40]);

  return (
    <div
      ref={ref}
      aria-hidden
      className="mx-auto w-[min(15rem,70%)] perspective-[1200px]"
    >
      <motion.div style={reduce ? undefined : { rotateX, rotateZ, y }}>
        <PhoneFrame>
          <PhoneScreen frame={170} />
        </PhoneFrame>
      </motion.div>
    </div>
  );
}
