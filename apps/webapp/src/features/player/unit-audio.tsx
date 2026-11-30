"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowCounterClockwise, SpeakerHigh } from "@phosphor-icons/react/dist/ssr";
import { isMustWatch, requiredWatchSeconds, type AudioBlock } from "@corelearn/contracts";

import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { formatClock, useWatchFrontier } from "@/features/player/use-watch-frontier";

/**
 * An audio block on a lesson page.
 *
 * The native `<audio controls>` element, deliberately: browsers give it a
 * keyboard-operable, screen-reader-labelled player for free, and a custom skin
 * would be a worse one. The surrounding card carries the branding instead.
 *
 * A must-listen recording counts the part played through, and a drag past it
 * on the native bar is put back (`useWatchFrontier`). DECISIONS 268–269.
 */
export function UnitAudio({
  content,
  title,
  resumeAt,
  watchedFrom,
  onPosition,
  onWatched,
  onComplete,
  alreadyComplete,
}: {
  content: Pick<
    AudioBlock,
    "fileUrl" | "transcript" | "durationSeconds" | "requiredPercent"
  >;
  title: string;
  resumeAt: number;
  /** How much of it the server has credited as listened to, from last time. */
  watchedFrom: number;
  onPosition: (seconds: number, watched: number) => void;
  onWatched?: (watched: number) => void;
  onComplete: () => void;
  alreadyComplete: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const hasResumed = useRef(false);
  const hasCompleted = useRef(alreadyComplete);
  const required = requiredWatchSeconds(content);
  const guarded = isMustWatch(content) && !alreadyComplete;
  const [putBackTo, setPutBackTo] = useState<number | null>(null);

  const onBlocked = useCallback((frontier: number) => {
    setPutBackTo(frontier);
  }, []);

  const { watched, frontierRef } = useWatchFrontier({
    mediaRef: audioRef,
    initial: watchedFrom,
    guarded,
    onBlocked,
  });

  useEffect(() => {
    if (putBackTo === null) return;
    const timer = window.setTimeout(() => {
      setPutBackTo(null);
    }, 4000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [putBackTo]);

  useEffect(() => {
    onWatched?.(watched);
    if (hasCompleted.current || required <= 0 || watched < required) return;
    hasCompleted.current = true;
    // The point that met the requirement goes out first: finishing asks the
    // server about the last report, which may predate it. DECISIONS 271.
    onPosition(audioRef.current?.currentTime ?? watched, frontierRef.current);
    onComplete();
  }, [frontierRef, onComplete, onPosition, onWatched, required, watched]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    function onLoadedMetadata() {
      if (hasResumed.current || !audio) return;
      hasResumed.current = true;
      if (resumeAt > 0 && resumeAt < audio.duration - 2) audio.currentTime = resumeAt;
    }

    function onTimeUpdate() {
      if (audio) onPosition(audio.currentTime, frontierRef.current);
    }

    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("timeupdate", onTimeUpdate);
    return () => {
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("timeupdate", onTimeUpdate);
    };
  }, [frontierRef, onPosition, resumeAt]);

  return (
    <div className="rounded-card border border-border bg-card p-6">
      <div className="flex items-center gap-4 pb-5">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-soft-foreground">
          <SpeakerHigh size={24} weight={ICON_WEIGHT} aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="font-medium">{title}</p>
          <p className="text-sm text-muted-foreground">Recording</p>
        </div>
      </div>

      <audio
        ref={audioRef}
        controls
        preload="metadata"
        src={content.fileUrl}
        className="w-full"
      >
        <track kind="captions" />
      </audio>

      {required > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 pt-3 text-sm">
          {putBackTo !== null ? (
            <span role="status" className="text-warning-foreground">
              You can skip ahead once you have listened that far. Back to{" "}
              {formatClock(putBackTo)}.
            </span>
          ) : guarded ? (
            <span className="inline-flex items-center gap-2 text-muted-foreground">
              <ArrowCounterClockwise size={16} weight={ICON_WEIGHT} aria-hidden />
              You can go back, but not skip ahead of what you have listened to.
            </span>
          ) : (
            <span />
          )}
          <span
            className={cn(
              "font-medium tabular-nums",
              watched >= required && "text-primary-strong",
            )}
          >
            Listened to {formatClock(Math.min(watched, content.durationSeconds))} of{" "}
            {formatClock(content.durationSeconds)}
          </span>
        </div>
      ) : null}

      {content.transcript ? (
        <details className="mt-5 border-t border-border pt-4">
          <summary className="cursor-pointer text-sm font-medium">Transcript</summary>
          <p className="mt-3 max-w-reading text-sm text-pretty text-muted-foreground">
            {content.transcript}
          </p>
        </details>
      ) : null}
    </div>
  );
}
