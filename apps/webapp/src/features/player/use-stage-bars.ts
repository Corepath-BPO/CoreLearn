"use client";

import { useEffect, useState } from "react";

/** How long the bars stay after the last sign of somebody there. */
const IDLE_MS = 3000;

/** Marks a bar over the picture, for the rule below. */
export const STAGE_BAR = "data-stage-bar";

function isInBar(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(`[${STAGE_BAR}]`) !== null;
}

/**
 * Focus somebody can see. A button clicked with the mouse keeps focus too,
 * and that must not hold the bars open over the whole video.
 */
function isKeyboardFocusInBar(target: EventTarget | null): boolean {
  return isInBar(target) && (target as Element).matches(":focus-visible");
}

/**
 * Whether the three bars over a full-screen video are showing: one rule for
 * all of them, so nobody is left with half a set of controls. DECISIONS 325.
 *
 * They show unless the video is playing and nobody has moved, touched or
 * pressed anything for three seconds — and stay while focus or the pointer is
 * in one of them, or while something else holds them (`held`: an open drawer
 * or dialog, the skip-ahead notice).
 *
 * media-chrome hides its own controls too, but by a timer that only listens
 * inside the player and lets a focused button fade, so in full screen its bar
 * follows this instead.
 */
export function useStageBars({
  stage,
  video,
  active,
  held,
}: {
  /** The element in full screen. */
  stage: HTMLElement | null;
  /** The video on it, or null while the next one loads. */
  video: HTMLVideoElement | null;
  active: boolean;
  held: boolean;
}): {
  shown: boolean;
  /** The video has played to its end, and has not been started again. */
  ended: boolean;
} {
  const [awake, setAwake] = useState(true);
  const [pointerInBar, setPointerInBar] = useState(false);
  const [focusInBar, setFocusInBar] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);

  const shown = !active || held || !playing || awake || pointerInBar || focusInBar;

  useEffect(() => {
    if (!active || !video) return;
    const media = video;

    // The time moving on is the one sign every kind of video gives that it is
    // really playing: YouTube and Vimeo do not always say "playing" again
    // after a wait.
    const onProgress = () => {
      if (!media.paused && !media.seeking && !media.ended) setPlaying(true);
    };
    const onStart = () => {
      setEnded(false);
    };
    const onStop = () => {
      setPlaying(false);
    };
    const onEnded = () => {
      setPlaying(false);
      setEnded(true);
    };

    onProgress();
    if (media.ended) onEnded();
    media.addEventListener("timeupdate", onProgress);
    media.addEventListener("playing", onProgress);
    media.addEventListener("play", onStart);
    media.addEventListener("seeking", onStart);
    media.addEventListener("pause", onStop);
    media.addEventListener("waiting", onStop);
    media.addEventListener("ended", onEnded);
    return () => {
      media.removeEventListener("timeupdate", onProgress);
      media.removeEventListener("playing", onProgress);
      media.removeEventListener("play", onStart);
      media.removeEventListener("seeking", onStart);
      media.removeEventListener("pause", onStop);
      media.removeEventListener("waiting", onStop);
      media.removeEventListener("ended", onEnded);
      setPlaying(false);
      setEnded(false);
    };
  }, [active, video]);

  // `video` too: a new one shows the bars, so its title is seen.
  useEffect(() => {
    if (!active || !stage) return;
    let timer: number | undefined;
    let lastX = -1;
    let lastY = -1;

    function sleep() {
      window.clearTimeout(timer);
      setAwake(false);
    }
    function wake() {
      window.clearTimeout(timer);
      timer = window.setTimeout(sleep, IDLE_MS);
      setAwake(true);
    }

    function onPointerMove(event: PointerEvent) {
      if (event.pointerType !== "mouse") return;
      // A browser may repeat the last position when the page under it changes.
      if (event.screenX === lastX && event.screenY === lastY) return;
      lastX = event.screenX;
      lastY = event.screenY;
      setPointerInBar(isInBar(event.target));
      wake();
    }
    function onPointerLeave() {
      setPointerInBar(false);
    }
    function onPointerUp(event: PointerEvent) {
      // A tap on the picture shows the bars, and a second one puts them away.
      // It never pauses: the play button does that.
      const onPicture =
        event.target instanceof Element &&
        event.target.matches("media-controller, [slot=media]");
      const showing = stage?.dataset.bars !== "hidden";
      if (event.pointerType === "touch" && onPicture && showing) sleep();
      else wake();
    }
    function readFocus() {
      setFocusInBar(isKeyboardFocusInBar(document.activeElement));
    }
    function onFocusOut(event: FocusEvent) {
      if (event.relatedTarget === null) setFocusInBar(false);
    }

    wake();
    readFocus();
    stage.addEventListener("pointermove", onPointerMove);
    stage.addEventListener("pointerleave", onPointerLeave);
    stage.addEventListener("pointerup", onPointerUp);
    stage.addEventListener("focusin", readFocus);
    stage.addEventListener("focusout", onFocusOut);
    // The document: with nothing focused, keys do not pass through the stage.
    document.addEventListener("keydown", wake);
    return () => {
      window.clearTimeout(timer);
      stage.removeEventListener("pointermove", onPointerMove);
      stage.removeEventListener("pointerleave", onPointerLeave);
      stage.removeEventListener("pointerup", onPointerUp);
      stage.removeEventListener("focusin", readFocus);
      stage.removeEventListener("focusout", onFocusOut);
      document.removeEventListener("keydown", wake);
      setPointerInBar(false);
      setFocusInBar(false);
    };
  }, [active, stage, video]);

  return { shown, ended };
}
