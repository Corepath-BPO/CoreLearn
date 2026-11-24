"use client";

import { motion, type Variants } from "motion/react";
import type { ReactNode } from "react";

import { EASE_OUT } from "@/lib/motion";

/**
 * Fade and rise as the block scrolls into view. Plays once: content that
 * re-hides every time it leaves the screen makes a page feel unfinished.
 */
export function Reveal({
  children,
  className,
  delay = 0,
  y = 24,
  amount = 0.3,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  y?: number;
  amount?: number;
}) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount }}
      transition={{ duration: 0.7, delay, ease: EASE_OUT }}
    >
      {children}
    </motion.div>
  );
}

const group: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
};

const member: Variants = {
  hidden: { opacity: 0, y: 36, rotateX: 10 },
  shown: { opacity: 1, y: 0, rotateX: 0, transition: { duration: 0.8, ease: EASE_OUT } },
};

/**
 * A group whose members enter one after another, each tipping up from a slight
 * backward lean. `as` keeps list semantics when the group is a list.
 */
export function Stagger({
  children,
  className,
  amount = 0.2,
  as = "div",
}: {
  children: ReactNode;
  className?: string;
  amount?: number;
  as?: "div" | "ul" | "ol";
}) {
  const Group = motion[as];
  return (
    <Group
      className={className}
      variants={group}
      initial="hidden"
      whileInView="shown"
      viewport={{ once: true, amount }}
      style={{ perspective: 1200 }}
    >
      {children}
    </Group>
  );
}

export function StaggerItem({
  children,
  className,
  as = "div",
}: {
  children: ReactNode;
  className?: string;
  as?: "div" | "li";
}) {
  const Member = motion[as];
  return (
    <Member
      className={className}
      variants={member}
      style={{ transformOrigin: "50% 100%" }}
    >
      {children}
    </Member>
  );
}
