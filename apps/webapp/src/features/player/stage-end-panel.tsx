"use client";

import { ArrowCounterClockwise, CaretRight, Lock } from "@phosphor-icons/react/dist/ssr";

import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

/** What Next opens, for somebody who has only the video in front of them. */
export type NextStop = {
  /** "Lesson 4", or "Part 2". */
  where: string;
  title: string;
  /** "Reading". */
  kind: string;
  /** Null when it is not known: a lesson still locked has not been sent. */
  staysFullScreen: boolean | null;
};

/**
 * Over the last frame, once a video in full screen has played to its end.
 *
 * Nothing starts by itself and nothing counts down: the learner says what is
 * next. Its Next is the lesson bar's, with the same label and the same lock.
 */
export function StageEndPanel({
  next,
  nextLabel,
  canGoOn,
  reason,
  onNext,
  onWatchAgain,
}: {
  /** Null on the course's last lesson. */
  next: NextStop | null;
  nextLabel: string;
  canGoOn: boolean;
  /** Why Next is not open: what the lesson bar says. */
  reason: string;
  onNext: () => void;
  onWatchAgain: () => void;
}) {
  return (
    <div className="fixed inset-x-0 top-0 bottom-[calc(var(--lesson-bar)+var(--playback-bar))] z-15 flex items-center justify-center bg-black/60 px-4 pt-16">
      <div className="flex max-h-full w-full max-w-120 flex-col items-center gap-4 overflow-y-auto rounded-card border border-border bg-background p-6 text-center shadow-overlay [@media(height<30rem)]:gap-1.5 [@media(height<30rem)]:p-2.5">
        <div className="flex flex-col gap-1">
          <p className="font-display text-xl font-semibold [@media(height<30rem)]:sr-only">
            Video finished
          </p>
          {next ? (
            <p className="text-sm text-pretty">
              Next: {next.where} · {next.title} · {next.kind}
            </p>
          ) : null}
        </div>
        {canGoOn ? null : (
          <p className="flex items-center gap-2 text-sm text-warning-foreground">
            <Lock size={16} weight={ICON_WEIGHT} aria-hidden className="shrink-0" />
            {reason}
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {canGoOn ? (
            <Button
              size="lg"
              className="font-bold"
              aria-label={next ? `${nextLabel}: ${next.title}` : undefined}
              onClick={onNext}
            >
              {nextLabel}
              <CaretRight weight="bold" />
            </Button>
          ) : null}
          <Button size="lg" variant="outline" onClick={onWatchAgain}>
            <ArrowCounterClockwise weight={ICON_WEIGHT} />
            Watch again
          </Button>
        </div>
        {canGoOn && next?.staysFullScreen === false ? (
          <p className="text-[13px] text-muted-foreground">Opens outside full screen</p>
        ) : null}
      </div>
    </div>
  );
}
