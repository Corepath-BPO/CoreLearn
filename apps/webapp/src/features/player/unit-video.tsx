"use client";

import { useCallback, useRef, useState } from "react";
import { videoSourceOf, type VideoBlock } from "@corelearn/contracts";

import { EmptyState } from "@corelearn/ui/components/empty-state";
import { ErrorIllustration } from "@corelearn/ui/components/illustrations";
import { cn } from "@corelearn/ui/lib/utils";

import { Transcript } from "@/features/player/transcript";
import { VideoPlayer } from "@/features/player/video-player";

export type UnitVideoProps = {
  content: Pick<VideoBlock, "playbackUrl" | "captionsUrl" | "transcript">;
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
  const source = videoSourceOf(content.playbackUrl);
  const [currentTime, setCurrentTime] = useState(resumeAt);
  const videoRef = useRef<HTMLVideoElement>(null);
  const duration = useRef(0);
  const hasCompleted = useRef(alreadyComplete);

  const onDuration = useCallback((seconds: number) => {
    duration.current = seconds;
  }, []);

  const onTime = useCallback(
    (seconds: number) => {
      setCurrentTime(seconds);
      onPosition(seconds);

      if (hasCompleted.current || duration.current <= 0) return;
      if ((seconds / duration.current) * 100 >= completeAtPercent) {
        hasCompleted.current = true;
        onComplete();
      }
    },
    [completeAtPercent, onComplete, onPosition],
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
    <div className={cn("grid gap-6", showTranscript && content.transcript && "lg:gap-8")}>
      <VideoPlayer
        source={source}
        captionsUrl={content.captionsUrl}
        resumeAt={resumeAt}
        onTime={onTime}
        onDuration={onDuration}
        mediaRef={videoRef}
      />

      {showTranscript && content.transcript ? (
        <Transcript
          cues={content.transcript}
          currentTime={currentTime}
          onSeek={(seconds) => {
            const video = videoRef.current;
            if (!video) return;
            video.currentTime = seconds;
            void video.play();
          }}
        />
      ) : null}
    </div>
  );
}
