"use client";

import type { Route } from "next";
import { createContext, useCallback, useContext, type ReactNode } from "react";

/**
 * Which of the two working areas a screen is in: administration, or the
 * instructor's. The course list, the builder, paths, enrolments, grading and
 * reports are the same screens in both — the API narrows what the instructor
 * area sees — so their links have to stay in whichever area they were opened
 * from. DECISIONS 216.
 */
export type Area = "admin" | "teach";

const AreaContext = createContext<Area>("admin");

export function AreaProvider({ area, children }: { area: Area; children: ReactNode }) {
  return <AreaContext.Provider value={area}>{children}</AreaContext.Provider>;
}

export function useArea(): Area {
  return useContext(AreaContext);
}

/**
 * A path in the current area: `href("/courses")` is `/admin/courses` in
 * administration and `/teach/courses` in the instructor area.
 */
export function useAreaHref(): (path: string) => Route {
  const area = useArea();
  // Stable, so lists that build their columns once keep doing so.
  return useCallback((path: string) => `/${area}${path}` as Route, [area]);
}
