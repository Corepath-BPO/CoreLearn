"use client";

import { motion } from "motion/react";
import { useState, type ReactNode } from "react";
import { Clock, EnvelopeSimple, ShieldCheck } from "@phosphor-icons/react/dist/ssr";

import { useReducedMotion } from "@corelearn/ui/hooks/use-reduced-motion";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";

import { useMediaQuery } from "@/lib/use-media-query";
import { EASE_OUT } from "@/lib/motion";
import { CONTACT_EMAIL } from "@/lib/site";
import type { Tone } from "@/lib/tone";

const ROUTES: { icon: PhosphorIcon; tone: Tone; title: string; body: ReactNode }[] = [
  {
    icon: EnvelopeSimple,
    tone: "leaf",
    title: "Anything at all",
    body: (
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        className="font-medium underline-offset-4 hover:underline"
      >
        {CONTACT_EMAIL}
      </a>
    ),
  },
  {
    icon: ShieldCheck,
    tone: "violet",
    title: "Procurement and security reviews",
    // The same inbox as the card above, so this opens a message about a review
    // rather than printing the address a second time.
    body: (
      <a
        href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Procurement or security review")}`}
        className="font-medium underline-offset-4 hover:underline"
      >
        Email us about a review
      </a>
    ),
  },
  {
    icon: Clock,
    tone: "teal",
    title: "When you will hear back",
    body: "Within one working day, from a person.",
  },
];

/**
 * The ways to reach us, as three cards fanned like a hand of cards. Point at
 * the hand, or tab into it, and it spreads so each one can be read and its
 * address clicked. On a phone they simply stack.
 */
export function RouteCards() {
  const reduce = useReducedMotion();
  const wide = useMediaQuery("(min-width: 1024px)");
  const [open, setOpen] = useState(false);
  const fanned = wide && !reduce && !open;

  return (
    <ul
      aria-label="Other ways to reach us"
      onPointerEnter={() => {
        setOpen(true);
      }}
      onPointerLeave={() => {
        setOpen(false);
      }}
      onFocus={() => {
        setOpen(true);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      className="mx-auto grid w-full max-w-md gap-4 perspective-[1200px]"
    >
      {ROUTES.map((route, index) => {
        const offset = index - 1;
        const Icon = route.icon;
        return (
          <motion.li
            key={route.title}
            data-tone={route.tone}
            initial={reduce ? false : { opacity: 0, x: 80, rotateY: -30 }}
            animate={{
              opacity: 1,
              x: fanned ? offset * -22 : 0,
              y: fanned ? offset * -30 : 0,
              rotate: fanned ? offset * 4 : 0,
              rotateY: fanned ? -12 : 0,
              scale: fanned ? 0.97 : 1,
            }}
            transition={{
              type: "spring",
              stiffness: 170,
              damping: 20,
              opacity: { duration: 0.6, delay: 0.5 + index * 0.12, ease: EASE_OUT },
            }}
            style={{ zIndex: ROUTES.length - Math.abs(offset) }}
            className="relative rounded-hero border border-border bg-card/80 p-6 shadow-overlay backdrop-blur-md"
          >
            <div
              aria-hidden
              className="tone-wash pointer-events-none absolute inset-0 rounded-[inherit]"
            />
            <div className="relative flex items-start gap-4">
              <span
                aria-hidden
                className="tone-chip tone-glow flex size-11 shrink-0 items-center justify-center rounded-full"
              >
                <Icon size={22} weight={ICON_WEIGHT} />
              </span>
              <div className="min-w-0">
                <h2 className="font-display text-lg">{route.title}</h2>
                <p className="pt-1 break-words text-muted-foreground">{route.body}</p>
              </div>
            </div>
          </motion.li>
        );
      })}
    </ul>
  );
}
