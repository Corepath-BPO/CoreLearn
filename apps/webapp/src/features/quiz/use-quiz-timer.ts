"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Counts down a timed attempt.
 *
 * What ticks is the clock, not the counter: the interval only records the
 * current time and the remaining seconds are derived from the attempt's
 * `startedAt`. A `setInterval` in a backgrounded tab is throttled to once a
 * second at best and often far less, so a counter that decremented itself
 * would quietly hand minutes back to anyone who switched away.
 *
 * `onExpire` fires exactly once.
 */
export function useQuizTimer({
  startedAt,
  limitSeconds,
  running,
  onExpire,
}: {
  startedAt: string | null;
  limitSeconds: number | null;
  running: boolean;
  onExpire: () => void;
}): number | null {
  const [now, setNow] = useState(() => Date.now());
  // Keyed by the attempt rather than a plain boolean: the hook outlives an
  // attempt, so a flag that never reset would stop the *next* timed attempt
  // from ever auto-submitting.
  const expiredFor = useRef<string | null>(null);
  const onExpireRef = useRef(onExpire);

  useEffect(() => {
    onExpireRef.current = onExpire;
  }, [onExpire]);

  const active = running && limitSeconds !== null && startedAt !== null;

  useEffect(() => {
    if (!active) return;

    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      window.clearInterval(id);
    };
  }, [active]);

  // Clamped to the limit at the top as well as to zero at the bottom. `now`
  // only advances while the timer is running, so restarting after a pause —
  // taking a quiz again from the results screen, say — leaves it a few minutes
  // behind for the one render before the first tick, and an unclamped
  // subtraction would offer more time than the quiz allows.
  const secondsLeft = active
    ? Math.min(
        limitSeconds,
        Math.max(
          0,
          Math.ceil((new Date(startedAt).getTime() + limitSeconds * 1000 - now) / 1000),
        ),
      )
    : null;

  useEffect(() => {
    if (secondsLeft !== 0 || startedAt === null) return;
    if (expiredFor.current === startedAt) return;
    expiredFor.current = startedAt;
    onExpireRef.current();
  }, [secondsLeft, startedAt]);

  return secondsLeft;
}

/** "9:58" — minutes and seconds, the shape a countdown is read in. */
export function formatCountdown(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${String(minutes)}:${String(rest).padStart(2, "0")}`;
}
