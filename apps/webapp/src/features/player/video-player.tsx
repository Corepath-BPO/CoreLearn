"use client";

import { useEffect, useRef, type RefObject } from "react";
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
import { type VideoSource } from "@corelearn/contracts";

import { cn } from "@corelearn/ui/lib/utils";

/** Playback speed is a preference, not a per-lesson decision. */
const RATE_KEY = "corelearn.player.rate";

export type VideoPlayerProps = {
  source: VideoSource;
  /** WebVTT. Not offered for YouTube or Vimeo, which bring their own. */
  captionsUrl: string | null;
  /** Where to start, in seconds. */
  resumeAt?: number;
  /** Every few hundred milliseconds while it plays. */
  onTime?: (seconds: number) => void;
  /** Once the length is known, for the builder to fill in. */
  onDuration?: (seconds: number) => void;
  /** The media element, for a caller that seeks it — the transcript does. */
  mediaRef?: RefObject<HTMLVideoElement | null>;
  className?: string;
};

/**
 * The lesson video, wherever it comes from, in the one player.
 *
 * An uploaded file and a linked one play in a plain `<video>`, a stream
 * through hls.js, and YouTube and Vimeo through their own players — each
 * behind an element that behaves like `<video>`, so the controls, the resume
 * point, the speed preference and "watched 90%" work the same for all of them.
 * See docs/DECISIONS.md 199.
 */
export function VideoPlayer({
  source,
  captionsUrl,
  resumeAt = 0,
  onTime,
  onDuration,
  mediaRef,
  className,
}: VideoPlayerProps) {
  const ownRef = useRef<HTMLVideoElement>(null);
  const videoRef = mediaRef ?? ownRef;
  const hasResumed = useRef(false);

  // Each wrapper registers its element on import; client only, because they
  // touch customElements as they load.
  useEffect(() => {
    switch (source.kind) {
      case "HLS":
        void import("hls-video-element");
        break;
      case "YOUTUBE":
        void import("youtube-video-element");
        break;
      case "VIMEO":
        void import("vimeo-video-element");
        break;
      default:
        break;
    }
  }, [source.kind]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    hasResumed.current = false;

    function onMetadata() {
      if (!video) return;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        onDuration?.(video.duration);
      }
      if (hasResumed.current || !(video.duration > 0)) return;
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
      if (video) onTime?.(video.currentTime);
    }

    function onRateChange() {
      if (!video) return;
      try {
        window.localStorage.setItem(RATE_KEY, String(video.playbackRate));
      } catch {
        // Preference just will not persist.
      }
    }

    // durationchange as well: YouTube and Vimeo learn the length after their
    // player loads, which is not always when metadata is announced.
    video.addEventListener("loadedmetadata", onMetadata);
    video.addEventListener("durationchange", onMetadata);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("ratechange", onRateChange);
    return () => {
      video.removeEventListener("loadedmetadata", onMetadata);
      video.removeEventListener("durationchange", onMetadata);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("ratechange", onRateChange);
    };
  }, [onDuration, onTime, resumeAt, source.url, videoRef]);

  const offersCaptions =
    captionsUrl !== null && source.kind !== "YOUTUBE" && source.kind !== "VIMEO";
  const track = offersCaptions ? (
    <track kind="captions" src={captionsUrl} srcLang="en" label="English" default />
  ) : null;

  // Keyed on the address, so a different video is a fresh element rather than
  // one wrapper asked to become another.
  const media = (() => {
    const common = {
      ref: videoRef,
      slot: "media",
      playsInline: true,
      className: "aspect-video w-full",
    };
    switch (source.kind) {
      case "HLS":
        return (
          <hls-video
            key={source.url}
            {...common}
            src={source.url}
            crossOrigin="anonymous"
          >
            {track}
          </hls-video>
        );
      case "YOUTUBE":
        // The no-cookie host: no YouTube tracking cookie until somebody plays.
        return (
          <youtube-video
            key={source.url}
            {...common}
            src={`https://www.youtube-nocookie.com/embed/${source.id}`}
          />
        );
      case "VIMEO":
        return <vimeo-video key={source.url} {...common} src={source.url} />;
      default:
        return (
          // The track is there whenever the lesson has captions; the builder asks
          // for them, but a lesson without any still has to play.
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video key={source.url} {...common} src={source.url} preload="metadata">
            {track}
          </video>
        );
    }
  })();

  return (
    <MediaController
      className={cn("block w-full overflow-hidden rounded-card bg-foreground", className)}
    >
      {media}
      <MediaControlBar>
        <MediaPlayButton />
        <MediaSeekBackwardButton seekOffset={10} />
        <MediaSeekForwardButton seekOffset={10} />
        <MediaTimeRange />
        <MediaTimeDisplay showDuration />
        <MediaMuteButton />
        <MediaVolumeRange />
        <MediaPlaybackRateButton rates={[0.75, 1, 1.25, 1.5, 1.75, 2]} />
        {offersCaptions ? <MediaCaptionsButton /> : null}
        <MediaFullscreenButton />
      </MediaControlBar>
    </MediaController>
  );
}
