"use client";

import { useEffect, useRef } from "react";
import { SpeakerHigh } from "@phosphor-icons/react/dist/ssr";
import type { AudioBlock } from "@corelearn/contracts";

import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

/**
 * An audio block on a lesson page.
 *
 * The native `<audio controls>` element, deliberately: browsers give it a
 * keyboard-operable, screen-reader-labelled player for free, and a custom skin
 * would be a worse one. The surrounding card carries the branding instead.
 */
export function UnitAudio({
  content,
  title,
  resumeAt,
  completeAtPercent,
  onPosition,
  onComplete,
  alreadyComplete,
}: {
  content: Pick<AudioBlock, "fileUrl" | "transcript">;
  title: string;
  resumeAt: number;
  completeAtPercent: number;
  onPosition: (seconds: number) => void;
  onComplete: () => void;
  alreadyComplete: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const hasResumed = useRef(false);
  const hasCompleted = useRef(alreadyComplete);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    function onLoadedMetadata() {
      if (hasResumed.current || !audio) return;
      hasResumed.current = true;
      if (resumeAt > 0 && resumeAt < audio.duration - 2) audio.currentTime = resumeAt;
    }

    function onTimeUpdate() {
      if (!audio) return;
      onPosition(audio.currentTime);
      if (hasCompleted.current || !audio.duration) return;
      if ((audio.currentTime / audio.duration) * 100 >= completeAtPercent) {
        hasCompleted.current = true;
        onComplete();
      }
    }

    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("timeupdate", onTimeUpdate);
    return () => {
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("timeupdate", onTimeUpdate);
    };
  }, [completeAtPercent, onComplete, onPosition, resumeAt]);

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
