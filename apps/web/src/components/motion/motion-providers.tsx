"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/**
 * With "reduce motion" switched on, Motion drops transforms and layout
 * animation and keeps the fades, so things still arrive — they just do not
 * travel. Scroll-linked values are outside its reach; each component that has
 * them checks `useReducedMotion` itself.
 */
export function MotionProviders({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
