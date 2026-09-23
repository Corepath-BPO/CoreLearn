"use client";

import { useEffect, useRef } from "react";

import { cn } from "@corelearn/ui/lib/utils";

export type TranscriptCue = { readonly startSeconds: number; readonly text: string };

function timestamp(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = Math.floor(seconds % 60);
  return `${String(minutes)}:${String(rest).padStart(2, "0")}`;
}

/**
 * The transcript panel, with click-to-seek.
 *
 * Each cue is a button rather than a styled div: jumping to a moment in a
 * video is an action, and it should be reachable by keyboard and announced as
 * something you can do. The active cue follows playback, but only scrolls
 * itself into view when it is off screen, so a learner reading ahead is not
 * yanked back.
 */
export function Transcript({
  cues,
  currentTime,
  onSeek,
}: {
  cues: readonly TranscriptCue[];
  currentTime: number;
  onSeek: (seconds: number) => void;
}) {
  const activeIndex = cues.reduce(
    (found, cue, index) => (currentTime >= cue.startSeconds ? index : found),
    -1,
  );
  const activeRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = activeRef.current;
    const container = containerRef.current;
    if (!active || !container) return;

    const activeBox = active.getBoundingClientRect();
    const containerBox = container.getBoundingClientRect();
    const offScreen =
      activeBox.top < containerBox.top || activeBox.bottom > containerBox.bottom;
    if (offScreen) active.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  return (
    <section
      aria-label="Transcript"
      className="rounded-card border border-border bg-card"
    >
      <h3 className="border-b border-border px-4 py-2.5 text-sm font-medium">
        Transcript
      </h3>
      <div ref={containerRef} className="max-h-80 overflow-y-auto p-2">
        <ol className="space-y-0.5">
          {cues.map((cue, index) => {
            const active = index === activeIndex;
            return (
              <li key={`${String(cue.startSeconds)}-${String(index)}`}>
                <button
                  ref={active ? activeRef : undefined}
                  type="button"
                  onClick={() => {
                    onSeek(cue.startSeconds);
                  }}
                  aria-current={active ? "true" : undefined}
                  className={cn(
                    "flex w-full gap-3 rounded-control px-2 py-1.5 text-left text-sm transition-colors duration-150",
                    active
                      ? "bg-primary-soft text-primary-soft-foreground"
                      : "hover:bg-muted",
                  )}
                >
                  <time className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                    {timestamp(cue.startSeconds)}
                  </time>
                  <span className="text-pretty">{cue.text}</span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
