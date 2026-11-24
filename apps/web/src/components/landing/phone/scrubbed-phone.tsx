"use client";

import {
  useMotionValueEvent,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { cn } from "@corelearn/ui/lib/utils";

import { BEAT_REST_FRAMES, JOURNEY, LearnerJourney } from "./learner-journey";
import { FrameContext } from "./timeline";

const LAST = JOURNEY.durationInFrames - 1;

function beatAt(progress: number): number {
  return Math.min(
    BEAT_REST_FRAMES.length - 1,
    Math.floor(progress * BEAT_REST_FRAMES.length),
  );
}

/** A phone's body: the bezel, the glass, the camera cut-out. */
export function PhoneFrame({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative rounded-[46px] bg-background p-[10px] ring-1 ring-border",
        "shadow-[0_40px_120px_-40px_color-mix(in_oklab,var(--primary)_45%,transparent)]",
        className,
      )}
    >
      <div className="relative aspect-[360/740] overflow-hidden rounded-[36px] bg-background">
        {children}
        <span className="absolute top-2 left-1/2 h-6 w-24 -translate-x-1/2 rounded-full bg-black/80" />
      </div>
    </div>
  );
}

/**
 * The learner's screen at one frame. Laid out at 360 × 740 and scaled as a
 * whole to its box, so it is the same picture at every phone size.
 */
export function PhoneScreen({ frame }: { frame: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState<number | null>(null);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setScale(entry.contentRect.width / JOURNEY.width);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <div ref={box} className="absolute inset-0">
      {scale === null ? null : (
        <div
          style={{
            width: JOURNEY.width,
            height: JOURNEY.height,
            transform: `scale(${String(scale)})`,
            transformOrigin: "0 0",
            position: "relative",
          }}
        >
          <FrameContext value={frame}>
            <LearnerJourney />
          </FrameContext>
        </div>
      )}
    </div>
  );
}

/**
 * The phone's screen, with its playhead bolted to the scrollbar:
 * scroll progress (0 to 1) → frame → spring-smoothed → the frame on screen.
 * The spring is what makes a mouse wheel's steps glide instead of jump.
 *
 * With reduced motion there are no in-between frames. The screen snaps to the
 * settled frame of whichever beat you are on, so the story still reads with
 * nothing moving.
 */
export function ScrubbedPhone({
  progress,
  reduce,
}: {
  progress: MotionValue<number>;
  reduce: boolean;
}) {
  const target = useTransform(progress, [0, 1], [0, LAST]);
  const smoothed = useSpring(target, { stiffness: 170, damping: 30, mass: 0.35 });

  const [frame, setFrame] = useState(0);
  const [beat, setBeat] = useState(0);
  useMotionValueEvent(smoothed, "change", (value) => {
    setFrame(Math.max(0, Math.min(LAST, Math.round(value))));
  });
  useMotionValueEvent(progress, "change", (value) => {
    setBeat(beatAt(value));
  });

  return <PhoneScreen frame={reduce ? (BEAT_REST_FRAMES[beat] ?? 0) : frame} />;
}
