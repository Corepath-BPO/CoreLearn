"use client";

import { motion, useMotionValue, useSpring, useTransform } from "motion/react";
import type { PointerEvent, ReactNode } from "react";

import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";
import { cn } from "@corelearn/ui/lib/utils";

import type { Tone } from "@/lib/tone";

/**
 * A card whose border and surface light up under the cursor, like a torch
 * passed over it, in its tone's colour (brand green without one). The light
 * is CSS (`.spotlight` in globals.css); this only tells it where the cursor
 * is, by writing two custom properties straight to the element, so moving the
 * mouse never re-renders anything.
 *
 * `tilt` also leans the card toward the cursor. Mouse only, and still under
 * reduced motion.
 */
export function SpotlightCard({
  children,
  className,
  tone,
  tilt = false,
}: {
  children: ReactNode;
  className?: string;
  tone?: Tone;
  tilt?: boolean;
}) {
  const reduce = useReducedMotion();
  const pointerX = useMotionValue(0.5);
  const pointerY = useMotionValue(0.5);
  const follow = { stiffness: 200, damping: 20, mass: 0.4 };
  const rotateX = useTransform(useSpring(pointerY, follow), [0, 1], [5, -5]);
  const rotateY = useTransform(useSpring(pointerX, follow), [0, 1], [-6, 6]);
  const leans = tilt && !reduce;

  function onMove(event: PointerEvent<HTMLDivElement>) {
    const card = event.currentTarget;
    const box = card.getBoundingClientRect();
    card.style.setProperty("--spot-x", `${String(event.clientX - box.left)}px`);
    card.style.setProperty("--spot-y", `${String(event.clientY - box.top)}px`);
    if (leans && event.pointerType === "mouse") {
      pointerX.set((event.clientX - box.left) / box.width);
      pointerY.set((event.clientY - box.top) / box.height);
    }
  }

  function onLeave() {
    pointerX.set(0.5);
    pointerY.set(0.5);
  }

  return (
    <div className="h-full perspective-[1000px]">
      <motion.div
        data-tone={tone}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
        style={leans ? { rotateX, rotateY } : undefined}
        className={cn(
          "spotlight relative h-full overflow-hidden rounded-hero border border-border bg-card/70 backdrop-blur-md",
          className,
        )}
      >
        {children}
      </motion.div>
    </div>
  );
}
