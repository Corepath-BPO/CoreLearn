import type { AudioBlock, VideoBlock } from "./page";

/**
 * What it takes to finish a lesson, and which lessons are open — the rules
 * the API enforces and the player shows, in one place so they cannot drift.
 * DECISIONS 267–269.
 */

/**
 * How long a page has to be open before it can be finished: half the lesson's
 * estimate, and never more than two minutes. DECISIONS 240, 268.
 *
 * A short page fits on screen, so its end is "reached" the moment it opens,
 * and a one-page PDF the same — Next, Next, Next finished a course of them in
 * seconds. Mark complete waits for it too now; it used to finish a page at
 * once.
 */
export function minimumReadSeconds(estimatedMinutes: number): number {
  return Math.min(120, Math.round((Math.max(0, estimatedMinutes) * 60) / 2));
}

/**
 * The fastest a recording plays in the player, and so the most watched time
 * one second of real time can be worth. Watching at 2× is still watching all
 * of it; claiming a ten-minute video in a single request is not. DECISIONS 268.
 */
export const MAX_PLAYBACK_RATE = 2;

/**
 * Slack in the server's clock checks, for the time a request spends in
 * flight and a player's report landing a moment before the second it is for.
 */
export const COMPLETION_CLOCK_SLACK_SECONDS = 5;

/**
 * How much short of the required point still counts. A player's last time
 * update before the end lands a fraction early, and a block's stored length
 * is whole seconds, so "all of it" would otherwise be out of reach by a
 * fraction of a second.
 */
export const WATCH_GRACE_SECONDS = 2;

/** Seconds of a video or audio block that have to be watched, or 0 for none. */
export function requiredWatchSeconds(
  block: Pick<VideoBlock | AudioBlock, "durationSeconds" | "requiredPercent">,
): number {
  if (block.requiredPercent === null) return 0;
  return Math.max(
    0,
    (block.durationSeconds * block.requiredPercent) / 100 - WATCH_GRACE_SECONDS,
  );
}

/**
 * Whether a block is one a learner may not skip ahead in: one with a part
 * that has to be watched. DECISIONS 269.
 */
export function isMustWatch(block: Pick<VideoBlock | AudioBlock, "requiredPercent">) {
  return block.requiredPercent !== null;
}

/**
 * The most watched time the server will credit for one report: what real
 * time since the last credit allows, at the fastest speed the player offers.
 * DECISIONS 268.
 */
export function creditableWatchSeconds(input: {
  /** Credited so far, for this block. */
  credited: number;
  /** What the player says has been watched. */
  claimed: number;
  /** The block's length; nothing beyond it is creditable. */
  durationSeconds: number;
  /** Seconds since the clock was last set: the last credit, else the opening. */
  elapsedSeconds: number;
}): number {
  const claimed = Math.min(Math.max(0, input.claimed), input.durationSeconds);
  if (claimed <= input.credited) return input.credited;
  const allowance =
    Math.max(0, input.elapsedSeconds) * MAX_PLAYBACK_RATE +
    COMPLETION_CLOCK_SLACK_SECONDS;
  return Math.min(claimed, input.credited + allowance);
}

/**
 * The lessons still locked in a course whose lessons open in order.
 *
 * A lesson is open when every lesson before it is finished, or when it is
 * finished itself: a lesson somebody has done stays open to look back at,
 * even when an author has since put a new one in front of it. Everything
 * else after the first unfinished lesson waits. DECISIONS 267.
 *
 * `orderedUnitIds` is the course's lessons as a learner sees them, in order:
 * without the ones still being written (DECISIONS 233), which are not there
 * to be finished.
 */
export function lockedUnitIds(
  orderedUnitIds: readonly string[],
  completedUnitIds: ReadonlySet<string>,
): Set<string> {
  const locked = new Set<string>();
  let blocked = false;
  for (const unitId of orderedUnitIds) {
    if (completedUnitIds.has(unitId)) continue;
    if (blocked) locked.add(unitId);
    blocked = true;
  }
  return locked;
}

/** The first lesson not yet finished, or null when every one is. */
export function firstUnfinishedUnitId(
  orderedUnitIds: readonly string[],
  completedUnitIds: ReadonlySet<string>,
): string | null {
  return orderedUnitIds.find((unitId) => !completedUnitIds.has(unitId)) ?? null;
}
