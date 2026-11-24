"use client";

import { cubicBezier } from "motion/react";
import { createContext, useContext } from "react";

import { EASE_OUT } from "@/lib/motion";

/*
 * Just enough of a video timeline for the phone on the landing page.
 *
 * The phone's screen is a pure function of a frame number, which is what lets
 * the scrollbar play it forwards and backwards with no extra work. These are
 * the few helpers that function needs. They follow Remotion's conventions
 * (30fps, `spring()` physics) so the screen could be moved into a Remotion
 * composition and rendered to video unchanged — but Remotion itself is not a
 * dependency, because its licence charges a company of four or more for using
 * it at all, and embedding its player in a product is billed by usage. See
 * docs/DECISIONS.md.
 */

export const FPS = 30;

export const FrameContext = createContext(0);

/** The frame the phone is showing. */
export function useTimelineFrame(): number {
  return useContext(FrameContext);
}

const easeOut = cubicBezier(...EASE_OUT);

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** 0 to 1, straight, across frames `from` to `to`; held at either end. */
export function linear(frame: number, from: number, to: number): number {
  return clamp01((frame - from) / (to - from));
}

/** 0 to 1, eased, across frames `from` to `to`; held at either end. */
export function ramp(frame: number, from: number, to: number): number {
  return easeOut(linear(frame, from, to));
}

/**
 * A spring settling from 0 to 1, `frames` after it was let go: mass 1, no
 * initial velocity, the same physics as Remotion's `spring()`. Negative frames
 * hold at 0, so scrubbing back past the start is clean.
 */
export function springAt(
  frames: number,
  { stiffness, damping, mass = 1 }: { stiffness: number; damping: number; mass?: number },
): number {
  if (frames <= 0) return 0;

  const t = frames / FPS;
  const natural = Math.sqrt(stiffness / mass);
  const ratio = damping / (2 * Math.sqrt(stiffness * mass));
  const decay = Math.exp(-ratio * natural * t);

  if (ratio < 1) {
    const ringing = natural * Math.sqrt(1 - ratio * ratio);
    return (
      1 -
      decay *
        (Math.cos(ringing * t) + ((ratio * natural) / ringing) * Math.sin(ringing * t))
    );
  }
  if (ratio === 1) return 1 - decay * (1 + natural * t);

  const creeping = natural * Math.sqrt(ratio * ratio - 1);
  return (
    1 -
    decay *
      (Math.cosh(creeping * t) + ((ratio * natural) / creeping) * Math.sinh(creeping * t))
  );
}
