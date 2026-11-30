"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

import {
  FRONTIER_TOLERANCE_SECONDS,
  advancedFrontier,
  allowedSeek,
} from "@/features/player/watch-frontier";

export { formatClock } from "@/features/player/watch-frontier";

/**
 * How far into a recording somebody has got by playing it. DECISIONS 268–269.
 *
 * The playhead says where a video is, not what was watched: drag it to the
 * end and it says "the end". So this keeps a second number, the frontier —
 * the furthest point reached by playing on from the start or from somewhere
 * already watched (`advancedFrontier`). That is what is reported as watched,
 * and what the server credits, no faster than real time allows.
 *
 * A must-watch recording (`guarded`) also may not be skipped ahead of its
 * frontier: a seek past it is put back. Rewinding, and playing forward again
 * up to the frontier, is always fine.
 *
 * Works on anything that behaves like a media element — `<video>`, `<audio>`,
 * and the hls-, youtube- and vimeo-video elements, which all raise `seeking`
 * and `timeupdate` and take `currentTime`.
 */
export function useWatchFrontier({
  mediaRef,
  initial,
  guarded,
  onBlocked,
}: {
  mediaRef: RefObject<HTMLMediaElement | null>;
  /** Watched already: the server's credit for this block, from last time. */
  initial: number;
  guarded: boolean;
  /** A skip ahead was put back. */
  onBlocked?: (frontier: number) => void;
}): {
  /** The frontier, for showing; updated a whole second at a time. */
  watched: number;
  /** The frontier now, for reporting. */
  frontierRef: RefObject<number>;
  /** Where a requested seek may go: the request, or the frontier if past it. */
  clampSeek: (seconds: number) => number;
} {
  const frontierRef = useRef(initial);
  const [watched, setWatched] = useState(initial);
  const last = useRef<{ time: number; at: number } | null>(null);
  const onBlockedRef = useRef(onBlocked);
  useEffect(() => {
    onBlockedRef.current = onBlocked;
  }, [onBlocked]);

  const clampSeek = useCallback(
    (seconds: number) => allowedSeek(frontierRef.current, seconds, guarded),
    [guarded],
  );

  useEffect(() => {
    const media = mediaRef.current;
    if (!media) return;

    function advanceTo(seconds: number) {
      if (seconds <= frontierRef.current) return;
      frontierRef.current = seconds;
      // Whole seconds are plenty for the line under the player, and a render
      // per time update is not.
      setWatched((shown) =>
        Math.floor(seconds) === Math.floor(shown) ? shown : seconds,
      );
    }

    function putBack(): boolean {
      if (!media || !guarded) return false;
      const allowed = allowedSeek(frontierRef.current, media.currentTime, guarded);
      if (allowed === media.currentTime) return false;
      media.currentTime = allowed;
      onBlockedRef.current?.(allowed);
      return true;
    }

    function onTimeUpdate() {
      if (!media) return;
      const at = performance.now();
      if (putBack()) {
        last.current = { time: frontierRef.current, at };
        return;
      }
      const time = media.currentTime;
      const previous = last.current;
      last.current = { time, at };
      if (!previous || media.paused || media.seeking) return;
      advanceTo(
        advancedFrontier({
          frontier: frontierRef.current,
          previous,
          time,
          at,
          playbackRate: media.playbackRate,
        }),
      );
    }

    function onSeeking() {
      putBack();
      if (media) last.current = { time: media.currentTime, at: performance.now() };
    }

    function onPlay() {
      // A pause is not watching: measure from when it starts again.
      if (media) last.current = { time: media.currentTime, at: performance.now() };
    }

    function onEnded() {
      if (!media) return;
      const end = Number.isFinite(media.duration) ? media.duration : media.currentTime;
      // Played to the end from inside what was watched: all of it is.
      if ((last.current?.time ?? 0) >= frontierRef.current - FRONTIER_TOLERANCE_SECONDS) {
        advanceTo(end);
      }
    }

    media.addEventListener("timeupdate", onTimeUpdate);
    media.addEventListener("seeking", onSeeking);
    media.addEventListener("play", onPlay);
    media.addEventListener("ended", onEnded);
    return () => {
      media.removeEventListener("timeupdate", onTimeUpdate);
      media.removeEventListener("seeking", onSeeking);
      media.removeEventListener("play", onPlay);
      media.removeEventListener("ended", onEnded);
    };
  }, [guarded, mediaRef]);

  return { watched, frontierRef, clampSeek };
}
