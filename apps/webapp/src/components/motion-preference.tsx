"use client";

import { useEffect } from "react";
import { useSession } from "@corelearn/api-client";

/**
 * Mirrors the saved "Reduce motion" preference onto `<html>`.
 *
 * The theme already honours `data-reduce-motion="true"` and `useReducedMotion`
 * already reads it — nothing was ever setting it, so the setting existed in
 * the contract and did nothing on screen. This is the missing wire.
 *
 * It only ever sets the attribute on, never off, when the preference is false:
 * the OS-level `prefers-reduced-motion` media query is honoured separately and
 * is not ours to override. Someone who asked their operating system for less
 * motion does not need CoreLearn second-guessing them.
 */
export function MotionPreference() {
  const session = useSession();
  const reduceMotion = session.data?.user.preferences.reduceMotion ?? false;

  useEffect(() => {
    const root = document.documentElement;
    if (reduceMotion) root.dataset.reduceMotion = "true";
    else delete root.dataset.reduceMotion;
  }, [reduceMotion]);

  return null;
}
