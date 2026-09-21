"use client";

import { useEffect, useRef, useState } from "react";
import {
  MediaCaptionsButton,
  MediaControlBar,
  MediaController,
  MediaFullscreenButton,
  MediaMuteButton,
  MediaPlaybackRateButton,
  MediaPlayButton,
  MediaSeekBackwardButton,
  MediaSeekForwardButton,
  MediaTimeDisplay,
  MediaTimeRange,
  MediaVolumeRange,
} from "media-chrome/react";
import type { VideoContent } from "@corelearn/contracts";

import { cn } from "@corelearn/ui/lib/utils";

import { Transcript } from "@/features/player/transcript";

/** Playback speed is a preference, not a per-lesson decision. */
const RATE_KEY = "corelearn.player.rate";

export type UnitVideoProps = {
  content: VideoContent;
  /** Where the learner got to last time, in seconds. */
  resumeAt: number;
  /** Percentage of the video that counts as watched. */
  completeAtPercent: number;
  onPosition: (seconds: number) => void;
  onComplete: () => void;
  alreadyComplete: boolean;
  showTranscript: boolean;
};

export function UnitVideo({
  content,
  resumeAt,
  completeAtPercent,
  onPosition,
  onComplete,
  alreadyComplete,
  showTranscript,
}: UnitVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [currentTime, setCurrentTime] = useState(resumeAt);
  const hasResumed = useRef(false);
  const hasCompleted = useRef(alreadyComplete);

  // hls-video-element registers <hls-video>. Imported for the side effect only,
  // and on the client only, because it touches customElements on load.
  useEffect(() => {
    void import("hls-video-element");
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    function onLoadedMetadata() {
      if (hasResumed.current || !video) return;
      hasResumed.current = true;
      // Resume to the exact second, not the nearest chunk.
      if (resumeAt > 0 && resumeAt < video.duration - 2) video.currentTime = resumeAt;

      try {
        const stored = window.localStorage.getItem(RATE_KEY);
        if (stored) video.playbackRate = Number(stored);
      } catch {
        // Preference unavailable; default rate is fine.
      }
    }

    function onTimeUpdate() {
      if (!video) return;
      setCurrentTime(video.currentTime);
      onPosition(video.currentTime);

      if (hasCompleted.current || !video.duration) return;
      const watched = (video.currentTime / video.duration) * 100;
      if (watched >= completeAtPercent) {
        hasCompleted.current = true;
        onComplete();
      }
    }

    function onRateChange() {
      if (!video) return;
      try {
        window.localStorage.setItem(RATE_KEY, String(video.playbackRate));
      } catch {
        // Preference just will not persist.
      }
    }

    video.addEventListener("loadedmetadata", onLoadedMetadata);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("ratechange", onRateChange);
    return () => {
      video.removeEventListener("loadedmetadata", onLoadedMetadata);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("ratechange", onRateChange);
    };
  }, [completeAtPercent, onComplete, onPosition, resumeAt]);

  function seekTo(seconds: number) {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = seconds;
    void video.play();
  }

  return (
    <div className={cn("grid gap-6", showTranscript && content.transcript && "lg:gap-8")}>
      <MediaController className="overflow-hidden rounded-card bg-foreground">
        <hls-video
          // hls-video extends HTMLVideoElement, so the ref type lines up.
          ref={videoRef}
          slot="media"
          src={content.playbackUrl}
          crossOrigin="anonymous"
          playsInline
          className="aspect-video w-full"
        >
          {content.captionsUrl ? (
            <track
              kind="captions"
              src={content.captionsUrl}
              srcLang="en"
              label="English"
              default
            />
          ) : null}
        </hls-video>

        <MediaControlBar>
          <MediaPlayButton />
          <MediaSeekBackwardButton seekOffset={10} />
          <MediaSeekForwardButton seekOffset={10} />
          <MediaTimeRange />
          <MediaTimeDisplay showDuration />
          <MediaMuteButton />
          <MediaVolumeRange />
          <MediaPlaybackRateButton rates={[0.75, 1, 1.25, 1.5, 1.75, 2]} />
          {content.captionsUrl ? <MediaCaptionsButton /> : null}
          <MediaFullscreenButton />
        </MediaControlBar>
      </MediaController>

      {showTranscript && content.transcript ? (
        <Transcript cues={content.transcript} currentTime={currentTime} onSeek={seekTo} />
      ) : null}
    </div>
  );
}
