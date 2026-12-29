"use client";

import { useEffect, useRef, type RefObject } from "react";
import { CornersIn, CornersOut } from "@phosphor-icons/react/dist/ssr";
import {
  MediaCaptionsButton,
  MediaChromeButton,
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

import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { STAGE_BAR } from "@/features/player/use-stage-bars";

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
  /**
   * In a lesson: full screen is the lesson's, not this player's, so that Next
   * and the rest come with it (`LessonStage`). While `on`, the picture fills
   * the box it is in. Without this, as in the builder, the player enlarges
   * itself.
   */
  fullScreen?: { on: boolean; onToggle: () => void };
  /** Starts by itself, where the browser allows it. */
  autoPlay?: boolean;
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
  fullScreen,
  autoPlay = false,
  className,
}: VideoPlayerProps) {
  const ownRef = useRef<HTMLVideoElement>(null);
  const videoRef = mediaRef ?? ownRef;
  /** The address already put at its resume point: once for each video. */
  const resumedFor = useRef<string | null>(null);
  const inLesson = fullScreen !== undefined;
  const filling = fullScreen?.on ?? false;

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

    function onMetadata() {
      if (!video) return;
      if (Number.isFinite(video.duration) && video.duration > 0) {
        onDuration?.(video.duration);
      }
      if (resumedFor.current === source.url || !(video.duration > 0)) return;
      resumedFor.current = source.url;
      // Resume to the exact second, not the nearest chunk.
      if (resumeAt > 0 && resumeAt < video.duration - 2) video.currentTime = resumeAt;

      try {
        const stored = window.localStorage.getItem(RATE_KEY);
        if (stored) video.playbackRate = Number(stored);
      } catch {
        // Preference unavailable; default rate is fine.
      }

      // From the resume point, so after the seek. Refused by the browser, it
      // waits, paused, for the play button.
      if (autoPlay) Promise.resolve(video.play()).catch(() => undefined);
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

    // On its own, a video that has played to its end hands the screen back.
    // In a lesson it stays: what to do next is there too.
    function onEnded() {
      if (!inLesson && document.fullscreenElement)
        void document.exitFullscreen().catch(() => undefined);
    }

    // durationchange as well: YouTube and Vimeo learn the length after their
    // player loads, which is not always when metadata is announced.
    video.addEventListener("loadedmetadata", onMetadata);
    video.addEventListener("durationchange", onMetadata);
    video.addEventListener("timeupdate", onTimeUpdate);
    video.addEventListener("ratechange", onRateChange);
    video.addEventListener("ended", onEnded);
    // A video the browser already has can be ready before this runs, and says
    // so only once.
    if (resumedFor.current !== source.url && video.readyState >= 1) onMetadata();
    return () => {
      video.removeEventListener("ended", onEnded);
      video.removeEventListener("loadedmetadata", onMetadata);
      video.removeEventListener("durationchange", onMetadata);
      video.removeEventListener("timeupdate", onTimeUpdate);
      video.removeEventListener("ratechange", onRateChange);
    };
  }, [autoPlay, inLesson, onDuration, onTime, resumeAt, source.url, videoRef]);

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
      className: cn(
        filling ? "size-full object-contain" : "aspect-video w-full",
        "group-data-[bars=hidden]/stage:cursor-none",
        // YouTube's frame keeps every move of the mouse to itself, and the
        // bars could never be brought back over it.
        filling && source.kind === "YOUTUBE" && "pointer-events-none",
        // Captions stand on the bars while those show, rather than behind them.
        filling &&
          "group-data-[bars=shown]/stage:[&::-webkit-media-text-track-container]:-translate-y-[calc(var(--lesson-bar)+var(--playback-bar))]",
      ),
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
      className={cn(
        "block w-full overflow-hidden rounded-card bg-[#0b0d09]",
        filling && [
          "h-full rounded-none -outline-offset-4 outline-ring group-data-[bars=hidden]/stage:cursor-none focus-visible:outline-4",
          // Green is 2.2:1 on a white picture, so its ring has a dark line
          // inside it, which stands out from the picture and the green alike.
          // Both are drawn here, over the outline, which is left for a system
          // whose own colours take shadows away.
          "after:pointer-events-none after:absolute after:inset-0 focus-visible:after:shadow-[inset_0_0_0_4px_var(--ring),inset_0_0_0_7px_#0b0d09]",
        ],
        className,
      )}
      // J, K, F and ? are the lesson's: the player's own J and K seek and
      // pause, on the same press that moves to another lesson.
      hotkeys={inLesson ? "noj nok nof noshift+/" : undefined}
    >
      {media}
      <MediaControlBar
        {...(filling ? { [STAGE_BAR]: "", noautohide: "" } : {})}
        className={cn(
          inLesson && [
            // The page's reset takes the controls' own padding off, which leaves
            // them 24px wide. This is 44, a finger's worth.
            "[&>[role=button]]:p-2.5",
            "@max-[30rem]/player:flex-wrap @max-[30rem]/player:[--media-tooltip-display:none]",
            "@max-[30rem]/player:[&>[role=button]:not(media-time-display)]:grow @max-[30rem]/player:[&>[role=button]:not(media-time-display)]:basis-11 @max-[30rem]/player:[&>[role=button]:not(media-time-display)]:px-0",
          ],
          filling && [
            // The lesson's bar is under this one.
            "mb-(--lesson-bar) bg-background/80 px-[max(0.5rem,env(safe-area-inset-left))] max-[22rem]:px-0 sm:px-3",
            "[--media-control-background:transparent]",
            // The player's own ring is a blue too dark for these bars.
            "[--media-focus-box-shadow:inset_0_0_0_2px_var(--ring)]",
            "transition-opacity duration-200 motion-reduce:transition-none",
            "group-data-[bars=hidden]/stage:pointer-events-none group-data-[bars=hidden]/stage:opacity-0",
          ],
        )}
      >
        <MediaPlayButton />
        <MediaSeekBackwardButton seekOffset={10} />
        <MediaSeekForwardButton seekOffset={10} />
        {/* On a narrow player the seek bar and the time get a row of their own
            above the buttons, and the volume is the phone's to set. */}
        <MediaTimeRange
          className={cn(
            inLesson &&
              "@max-[30rem]/player:order-first @max-[30rem]/player:min-h-0 @max-[30rem]/player:basis-[calc(100%-9rem)]",
          )}
        />
        <MediaTimeDisplay
          showDuration
          className={cn(
            inLesson &&
              "@max-[30rem]/player:order-first @max-[30rem]/player:grow @max-[30rem]/player:basis-36",
          )}
        />
        <MediaMuteButton />
        <MediaVolumeRange className={cn(inLesson && "@max-[30rem]/player:hidden")} />
        <MediaPlaybackRateButton rates={[0.75, 1, 1.25, 1.5, 1.75, 2]} />
        {offersCaptions ? <MediaCaptionsButton /> : null}
        {fullScreen ? (
          <FullScreenButton on={filling} onToggle={fullScreen.onToggle} />
        ) : (
          <MediaFullscreenButton />
        )}
      </MediaControlBar>
    </MediaController>
  );
}

/** The lesson's Full screen, looking like the controls beside it. */
function FullScreenButton({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const Icon = on ? CornersIn : CornersOut;
  const label = on ? "Leave full screen" : "Full screen";
  return (
    <MediaChromeButton
      aria-label={label}
      onClick={(event) => {
        onToggle();
        // After a click, on to the picture, where Space plays and pauses: left
        // here, the next Space would leave full screen again.
        if (event.detail > 0)
          event.currentTarget.closest<HTMLElement>("media-controller")?.focus();
      }}
      // The element is not a button, and does not turn keys into clicks.
      onKeyUp={(event) => {
        if (event.key === "Enter" || event.key === " ") onToggle();
      }}
    >
      {/* Out of the pointer's way: the icon changes under it on a press, and
          Chrome goes on thinking the one taken away is hovered, which leaves
          the tooltip up. */}
      <Icon weight={ICON_WEIGHT} aria-hidden className="pointer-events-none" />
      <span slot="tooltip-content">{label}</span>
    </MediaChromeButton>
  );
}
