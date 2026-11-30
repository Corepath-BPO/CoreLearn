/**
 * The decisions behind `useWatchFrontier`, without a media element, so they
 * can be tested. DECISIONS 268–269.
 */

/** How far past the frontier still counts as at it: time updates are coarse. */
export const FRONTIER_TOLERANCE_SECONDS = 1.5;

/**
 * Where the frontier is after one time update.
 *
 * It moves on only when the playhead has played on rather than jumped:
 * forward by no more than the time that passed at this speed (with room for a
 * coarse update), from somewhere already watched.
 */
export function advancedFrontier(input: {
  frontier: number;
  /** The playhead and the clock at the previous update. */
  previous: { time: number; at: number };
  /** The playhead and the clock now, the clock in milliseconds. */
  time: number;
  at: number;
  playbackRate: number;
}): number {
  const step = input.time - input.previous.time;
  const elapsed = (input.at - input.previous.at) / 1000;
  const plausible =
    step >= 0 && step <= elapsed * Math.max(1, input.playbackRate) * 1.5 + 1;
  const fromWatched = input.previous.time <= input.frontier + FRONTIER_TOLERANCE_SECONDS;
  return plausible && fromWatched ? Math.max(input.frontier, input.time) : input.frontier;
}

/** Where a seek may go: anywhere, unless guarded and past the frontier. */
export function allowedSeek(
  frontier: number,
  requested: number,
  guarded: boolean,
): number {
  return guarded && requested > frontier + FRONTIER_TOLERANCE_SECONDS
    ? frontier
    : requested;
}

/** Minutes and seconds, as a player shows them: "3:20", "1:02:05". */
export function formatClock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return hours > 0
    ? `${String(hours)}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${String(minutes)}:${rest}`;
}
