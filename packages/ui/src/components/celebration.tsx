"use client";

import { useEffect, useRef, type ReactNode } from "react";

import { cn } from "@corelearn/ui/lib/utils";
import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";

export type CelebrationProps = {
  /** Flip to true at the moment worth celebrating. Firing is one-shot. */
  active: boolean;
  children: ReactNode;
  /** Announced to assistive tech the moment it fires. */
  announcement: string;
  className?: string;
};

/**
 * The orchestrated moment: course completion, badge unlock, level up.
 *
 * Reduced motion gets a short crossfade and no confetti — the brief is
 * explicit that confetti is not shown at all, not merely shortened. The
 * announcement is the same either way, so the achievement is never conveyed
 * by the animation alone.
 *
 * canvas-confetti is imported dynamically so its bundle never loads for the
 * viewers who will not see it.
 */
export function Celebration({
  active,
  children,
  announcement,
  className,
}: CelebrationProps) {
  const reducedMotion = useReducedMotion();
  const hasFired = useRef(false);

  useEffect(() => {
    if (!active || hasFired.current) return;
    hasFired.current = true;

    if (reducedMotion) return;

    let cancelled = false;
    void import("canvas-confetti").then(({ default: confetti }) => {
      if (cancelled) return;

      // Confetti draws to a canvas, so it needs resolved colour values rather
      // than CSS variables. Reading them from the document keeps the burst on
      // theme instead of pinning hex values that would drift.
      const styles = getComputedStyle(document.documentElement);
      const token = (name: string) => styles.getPropertyValue(name).trim();
      const brand = ["--primary", "--reward", "--primary-strong", "--primary-200"]
        .map(token)
        .filter(Boolean);
      const shared = { colors: brand, disableForReducedMotion: true } as const;

      void confetti({ ...shared, particleCount: 60, spread: 70, origin: { y: 0.6 } });
      window.setTimeout(() => {
        if (cancelled) return;
        void confetti({
          ...shared,
          particleCount: 40,
          spread: 100,
          origin: { x: 0.2, y: 0.5 },
        });
        void confetti({
          ...shared,
          particleCount: 40,
          spread: 100,
          origin: { x: 0.8, y: 0.5 },
        });
      }, 180);
    });

    return () => {
      cancelled = true;
    };
  }, [active, reducedMotion]);

  return (
    <div
      className={cn(
        "transition-opacity",
        reducedMotion ? "duration-200" : "duration-700 ease-celebrate",
        active ? "opacity-100" : "opacity-0",
        !reducedMotion && active && "motion-safe:animate-in motion-safe:zoom-in-95",
        className,
      )}
    >
      {active ? (
        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>
      ) : null}
      {children}
    </div>
  );
}
