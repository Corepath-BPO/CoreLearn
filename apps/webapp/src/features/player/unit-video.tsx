"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Lock } from "@phosphor-icons/react/dist/ssr";
import {
  isMustWatch,
  requiredWatchSeconds,
  videoSourceOf,
  type VideoBlock,
} from "@corelearn/contracts";

import { EmptyState } from "@corelearn/ui/components/empty-state";
import { ErrorIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { useHoldBars, useLessonStage } from "@/features/player/lesson-stage";
import { Transcript } from "@/features/player/transcript";
import { formatClock, useWatchFrontier } from "@/features/player/use-watch-frontier";
import { VideoPlayer } from "@/features/player/video-player";
import { WatchedLine } from "@/features/player/watched-line";

export type UnitVideoProps = {
  content: Pick<
    VideoBlock,
    | "id"
    | "playbackUrl"
    | "captionsUrl"
    | "transcript"
    | "durationSeconds"
    | "requiredPercent"
  >;
  /** Where the learner got to last time, in seconds. */
  resumeAt: number;
  /** How much of it the server has credited as watched, from last time. */
  watchedFrom: number;
  /** Every few hundred milliseconds while it plays: the playhead, and what has been watched. */
  onPosition: (seconds: number, watched: number) => void;
  /** As the watched part grows, whole seconds at a time. */
  onWatched?: (watched: number) => void;
  /** Once enough has been watched to count. */
  onComplete: () => void;
  /** Its requirement is already met: watching is free from here. */
  alreadyComplete: boolean;
  showTranscript: boolean;
  /** Off where the footer, always in sight, says the same. */
  showWatchedLine: boolean;
  /** This is the video in full screen: it covers the window, and only it shows. */
  staged: boolean;
  /** On the player. */
  className?: string;
};

/**
 * A video block on a lesson page.
 *
 * What counts as watched is the part played through, not where the playhead
 * is (`useWatchFrontier`), and a must-watch video cannot be skipped ahead of
 * it until enough has been watched to count. DECISIONS 268–269.
 */
export function UnitVideo({
  content,
  resumeAt,
  watchedFrom,
  onPosition,
  onWatched,
  onComplete,
  alreadyComplete,
  showTranscript,
  showWatchedLine,
  staged,
  className,
}: UnitVideoProps) {
  const { enter, exit, setVideo } = useLessonStage();
  // Opened with the screen already full: Next was pressed to go on watching.
  const [arrivedStaged] = useState(staged);
  const source = videoSourceOf(content.playbackUrl);
  const required = requiredWatchSeconds(content);
  const guarded = isMustWatch(content) && !alreadyComplete;
  const [currentTime, setCurrentTime] = useState(resumeAt);
  const [putBackTo, setPutBackTo] = useState<number | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hasCompleted = useRef(alreadyComplete);

  const onBlocked = useCallback((frontier: number) => {
    setPutBackTo(frontier);
  }, []);

  const { watched, frontierRef, clampSeek } = useWatchFrontier({
    mediaRef: videoRef,
    initial: watchedFrom,
    guarded,
    onBlocked,
  });

  useEffect(() => {
    if (!staged) return;
    setVideo(videoRef.current);
    return () => {
      setVideo(null);
    };
  }, [setVideo, staged]);

  // The button that opened it went with the last lesson, and took the focus:
  // the picture has it now, and Space and the arrows with it.
  useEffect(() => {
    if (!arrivedStaged || document.activeElement !== document.body) return;
    videoRef.current
      ?.closest<HTMLElement>("media-controller")
      ?.focus({ preventScroll: true });
  }, [arrivedStaged]);

  useHoldBars(staged && putBackTo !== null);

  // The notice says what happened, then gets out of the way.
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
    // The point that met the requirement goes out first. The last report can
    // be from the time update before it, which falls just short, and that
    // report is what the server checks the finish against. DECISIONS 271.
    onPosition(videoRef.current?.currentTime ?? watched, frontierRef.current);
    onComplete();
  }, [frontierRef, onComplete, onPosition, onWatched, required, watched]);

  const onTime = useCallback(
    (seconds: number) => {
      setCurrentTime(seconds);
      onPosition(seconds, frontierRef.current);
    },
    [frontierRef, onPosition],
  );

  if (source === null) {
    // Saved before the builder checked addresses, or edited outside it.
    return (
      <EmptyState
        illustration={<ErrorIllustration />}
        title="This video cannot be played"
        body="Its address is not one the player knows. Let whoever runs this course know, and carry on with the next lesson."
      />
    );
  }

  return (
    <div
      className={cn(
        "grid gap-6",
        !staged && showTranscript && content.transcript && "lg:gap-8",
      )}
    >
      <div className="grid gap-3">
        <div
          className={cn("@container/player", staged ? "fixed inset-0 z-10" : "relative")}
        >
          <VideoPlayer
            source={source}
            captionsUrl={content.captionsUrl}
            resumeAt={resumeAt}
            onTime={onTime}
            mediaRef={videoRef}
            clampSeek={guarded ? clampSeek : undefined}
            onSeekBlocked={onBlocked}
            fullScreen={{
              on: staged,
              onToggle: () => {
                if (staged) exit();
                else enter(content.id);
              },
            }}
            autoPlay={arrivedStaged}
            className={className}
          />
          {putBackTo !== null ? (
            <p
              role="status"
              className={cn(
                "absolute left-1/2 flex w-max max-w-[90%] -translate-x-1/2 items-center gap-2.5 rounded-card bg-card px-3.5 py-2.5 text-sm text-card-foreground shadow-overlay",
                // In full screen, under the top bar: captions have the foot.
                staged
                  ? "top-[calc(5rem+env(safe-area-inset-top))]"
                  : "bottom-16 @max-[30rem]/player:bottom-26",
              )}
            >
              <Lock
                size={18}
                weight={ICON_WEIGHT}
                aria-hidden
                className="shrink-0 text-warning-foreground"
              />
              You can skip ahead once you have watched that far. Back to{" "}
              {formatClock(putBackTo)}.
            </p>
          ) : null}
        </div>

        {showWatchedLine && !staged && required > 0 ? (
          <WatchedLine
            watched={watched}
            required={required}
            durationSeconds={content.durationSeconds}
            requiredPercent={content.requiredPercent}
            noun="video"
            verb="Watched"
          />
        ) : null}
      </div>

      {!staged && showTranscript && content.transcript ? (
        <Transcript
          cues={content.transcript}
          currentTime={currentTime}
          onSeek={(seconds) => {
            const video = videoRef.current;
            if (!video) return;
            const allowed = guarded ? clampSeek(seconds) : seconds;
            if (allowed !== seconds) onBlocked(allowed);
            video.currentTime = allowed;
            void video.play();
          }}
        />
      ) : null}
    </div>
  );
}
