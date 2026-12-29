"use client";

import { useSyncExternalStore } from "react";
import type { Route } from "next";

import { courseHomeHref, rememberedOrigin } from "@/features/course/course-origin";

// Session storage has no event within one tab, and the player only needs the
// value the course page left there before the lesson opened.
const subscribe = () => () => undefined;

/**
 * The course's address for links back from a lesson, saying where the course
 * was opened from when this tab knows (DECISIONS 328). The server render has
 * no storage, so it gives the plain address and the browser fills it in.
 */
export function useCourseHome(slug: string): Route {
  const from = useSyncExternalStore(
    subscribe,
    () => rememberedOrigin(slug),
    () => null,
  );
  return courseHomeHref(slug, from);
}
