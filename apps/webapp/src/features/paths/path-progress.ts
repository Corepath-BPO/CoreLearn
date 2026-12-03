import type { PathDetail, PathStep } from "@corelearn/contracts";

/** A step's share of the way through, with a finished course always 100. */
export function stepPercent(step: PathStep): number {
  return step.status === "COMPLETED" ? 100 : step.progressPercent;
}

/**
 * How far through a path someone is, as a whole percentage.
 *
 * Each course counts the same, whatever its length, so the number agrees with
 * "2 of 4 courses done" sitting beside it: half the courses finished reads as
 * 50%, not as whatever their minutes happen to add up to. DECISIONS 275.
 */
export function pathPercent(path: Pick<PathDetail, "steps">): number {
  if (path.steps.length === 0) return 0;
  const sum = path.steps.reduce((total, step) => total + stepPercent(step), 0);
  const percent = Math.round(sum / path.steps.length);
  // Rounding must not call a path finished while a course in it is not.
  const allDone = path.steps.every((step) => step.status === "COMPLETED");
  return allDone ? 100 : Math.min(99, percent);
}
