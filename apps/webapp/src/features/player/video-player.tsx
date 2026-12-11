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
  /**
   * For a must-watch video: where a seek asked for by the controls may go.
   * A request past the point watched is turned into one to that point.
   * DECISIONS 269.
   */
  clampSeek?: (seconds: number) => number;
  /** A seek from the controls was held back to the point watched. */
  onSeekBlocked?: (seconds: number) => void;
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
 *
 * Seeking from the controls — the bar, the ten-second buttons, the arrow keys
 * — reaches the media as a request to the controller, which is where a
 * must-watch video's limit is applied (`clampSeek`), so the playhead never
 * jumps there in the first place. A seek from anywhere else (YouTube's or
 * Vimeo's own controls, the console) is put back by `useWatchFrontier`.
 */
export function VideoPlayer({
  source,
  captionsUrl,
  resumeAt = 0,
  onTime,
  onDuration,
  mediaRef,
  clampSeek,
  onSeekBlocked,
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

    /*
     * Full screen hides the lesson's Next button, so a video that has played
     * to its end hands the screen back: the learner is looking at what to do
     * next, not at a stopped frame with no way on.
     */
    function onEnded() {
      if (document.fullscreenElement)
        void document.exitFullscreen().catch(() => undefined);
    }

    // durationchange as well: YouTube and Vimeo learn the length after their
    // player loads, which is not always when metadata is announced.
    video.addEventListener("loadedmetadata", onMetadata);
    video.addEventListener("durationchange", onMetadata);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("ratechange", onRateChange);
    video.addEventListener("ended", onEnded);
    return () => {
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("loadedmetadata", onMetadata);
      video.removeEventListener("durationchange", onMetadata);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("ratechange", onRateChange);
    };
  }, [onDuration, onTime, resumeAt, source.url, videoRef]);

  useEffect(() => {
    if (!clampSeek) return;
    const controller = videoRef.current?.closest("media-controller");
    if (!controller) return;
    const target = controller;

    // Capture, on the controller: this runs before its own handler, which is
    // the one that would move the playhead.
    function onSeekRequest(event: Event) {
      const requested = (event as CustomEvent<unknown>).detail;
      if (typeof requested !== "number" || !clampSeek) return;
      const allowed = clampSeek(requested);
      if (allowed === requested) return;
      event.stopImmediatePropagation();
      target.dispatchEvent(
        new CustomEvent("mediaseekrequest", {
          detail: allowed,
          bubbles: true,
          composed: true,
        }),
      );
      onSeekBlocked?.(allowed);
    }

    target.addEventListener("mediaseekrequest", onSeekRequest, { capture: true });
    return () => {
      target.removeEventListener("mediaseekrequest", onSeekRequest, { capture: true });
    };
  }, [clampSeek, onSeekBlocked, source.url, videoRef]);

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
            // YouTube's own keys jump about (the number keys to a tenth each),
            // and work inside its frame where nothing here can see them.
            config={clampSeek ? { disablekb: 1 } : undefined}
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
      // Black in either theme: the dark theme's foreground is near white, which
      // is no colour for the frame round a picture that has not loaded yet.
      className={cn("block w-full overflow-hidden rounded-card bg-[#0b0d09]", className)}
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
