"use client";

import {
  motion,
  useMotionValue,
  useScroll,
  useSpring,
  useTime,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useEffect } from "react";
import {
  Certificate,
  ChartBar,
  ClipboardText,
  Medal,
  NotePencil,
  Path,
  Question,
  SlidersHorizontal,
  UsersThree,
  VideoCamera,
} from "@phosphor-icons/react/dist/ssr";

import { BrandMark } from "@corelearn/ui/components/brand";
import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

import type { Tone } from "@/lib/tone";

const ORBIT: { icon: PhosphorIcon; label: string; tone: Tone }[] = [
  { icon: VideoCamera, label: "Video", tone: "leaf" },
  { icon: NotePencil, label: "Notes", tone: "sky" },
  { icon: Question, label: "Quizzes", tone: "violet" },
  { icon: ClipboardText, label: "Assignments", tone: "teal" },
  { icon: Medal, label: "Streaks", tone: "gold" },
  { icon: SlidersHorizontal, label: "Drag and drop", tone: "sky" },
  { icon: Path, label: "Paths", tone: "leaf" },
  { icon: UsersThree, label: "Groups", tone: "teal" },
  { icon: ChartBar, label: "Reports", tone: "violet" },
  { icon: Certificate, label: "Certificates", tone: "gold" },
];

/** How far the ring is tipped back from facing you, in degrees. */
const TIP = 64;

/**
 * Everything the product does, orbiting the mark: a ring of features turning
 * slowly in 3D, faster as you scroll, and tipping toward the cursor. Each
 * chip turns against the ring so it always faces you, and the ones passing
 * behind the mark go behind it.
 *
 * CSS 3D rather than WebGL, so the labels stay crisp text.
 */
export function FeatureOrbit() {
  const reduce = useReducedMotion();
  const time = useTime();
  const { scrollY } = useScroll();
  const spin = useTransform(() => time.get() * 0.006 + scrollY.get() * 0.08);

  const pointerY = useMotionValue(0);
  const pointerX = useMotionValue(0);
  const tip = useSpring(
    useTransform(pointerY, (y) => TIP + y * 10),
    { stiffness: 80, damping: 18 },
  );
  const turn = useSpring(
    useTransform(pointerX, (x) => x * 10),
    { stiffness: 80, damping: 18 },
  );

  useEffect(() => {
    if (reduce) return;
    function onMove(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      pointerX.set((event.clientX / window.innerWidth) * 2 - 1);
      pointerY.set((event.clientY / window.innerHeight) * 2 - 1);
    }
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
    };
  }, [pointerX, pointerY, reduce]);

  const still = useMotionValue(0);
  const ringSpin = reduce ? still : spin;
  const ringTip = reduce ? TIP : tip;
  const standUp = useTransform(tip, (value) => -value);

  return (
    <div
      aria-hidden
      className="relative mx-auto aspect-square w-full max-w-[34rem] [--radius:min(14.5rem,38vw)] perspective-[1400px]"
    >
      <div className="absolute inset-[18%] rounded-full bg-[radial-gradient(closest-side,color-mix(in_oklab,var(--primary)_30%,transparent),transparent)] blur-2xl" />
      <motion.div
        style={{ rotateX: ringTip, rotateY: reduce ? 0 : turn }}
        className="absolute inset-0 transform-3d"
      >
        <motion.div
          style={{ rotate: ringSpin }}
          className="absolute inset-0 transform-3d"
        >
          <div className="absolute top-1/2 left-1/2 size-[calc(var(--radius)*2)] -translate-1/2 rounded-full border border-primary/30" />
          <div className="absolute top-1/2 left-1/2 size-[calc(var(--radius)*1.45)] -translate-1/2 rounded-full border border-dashed border-foreground/10" />
          {ORBIT.map((item, index) => (
            <OrbitChip
              key={item.label}
              item={item}
              angle={(index / ORBIT.length) * 360}
              spin={ringSpin}
              tip={reduce ? still : tip}
              fixedTip={reduce}
            />
          ))}
        </motion.div>
        <motion.div
          style={{ rotateX: reduce ? -TIP : standUp }}
          className="absolute top-1/2 left-1/2 -translate-1/2 transform-3d"
        >
          <BrandMark
            size={120}
            className="drop-shadow-[0_0_30px_color-mix(in_oklab,var(--primary)_60%,transparent)]"
          />
        </motion.div>
      </motion.div>
    </div>
  );
}

function OrbitChip({
  item,
  angle,
  spin,
  tip,
  fixedTip,
}: {
  item: (typeof ORBIT)[number];
  angle: number;
  spin: MotionValue<number>;
  tip: MotionValue<number>;
  fixedTip: boolean;
}) {
  // Undo the ring's turn and tip, so the chip faces the viewer wherever it is.
  const unspin = useTransform(spin, (value) => -value);
  const untip = useTransform(tip, (value) => -value);
  const Icon = item.icon;

  return (
    <div
      className="absolute top-1/2 left-1/2 transform-3d"
      style={{
        transform: `rotate(${String(angle)}deg) translateY(calc(var(--radius) * -1)) rotate(${String(-angle)}deg)`,
      }}
    >
      <motion.div
        style={{ rotate: unspin, rotateX: fixedTip ? -TIP : untip }}
        className="-translate-1/2"
      >
        <span
          data-tone={item.tone}
          className="flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-sm whitespace-nowrap shadow-overlay"
        >
          <span className="tone-chip flex size-6 items-center justify-center rounded-full">
            <Icon size={14} weight={ICON_WEIGHT} />
          </span>
          {item.label}
        </span>
      </motion.div>
    </div>
  );
}
