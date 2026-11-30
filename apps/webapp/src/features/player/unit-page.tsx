"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  CaretLeft,
  CaretRight,
  CheckSquare,
  Info,
  Lightbulb,
  Square,
} from "@phosphor-icons/react/dist/ssr";
import {
  isMustWatch,
  requiredWatchSeconds,
  timedBlocksOf,
  type AudioBlock,
  type CompletionCriteria,
  type ImageBlock,
  type ListBlock,
  type PageBlock,
  type PageContent,
  type TextBlock,
  type VideoBlock,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import {
  ChartView,
  FlashcardsView,
  LabelledGraphicView,
  ProcessView,
  TabsView,
} from "@/features/player/interactive-blocks";
import { Html } from "@/features/player/page-html";
import { PracticeQuestion } from "@/features/player/practice-question";
import { UnitAudio } from "@/features/player/unit-audio";
import { UnitEmbed } from "@/features/player/unit-embed";
import { UnitPdf } from "@/features/player/unit-pdf";
import { UnitVideo } from "@/features/player/unit-video";
import { formatClock } from "@/features/player/use-watch-frontier";

function TextView({ block }: { block: TextBlock }) {
  switch (block.style) {
    case "PLAIN":
      return <Html html={block.html} />;
    case "TWO_COLUMN":
      return <Html html={block.html} className="max-w-none md:columns-2 md:gap-10" />;
    case "NOTE":
    case "TIP": {
      const Icon = block.style === "NOTE" ? Info : Lightbulb;
      return (
        <aside
          className={cn(
            "flex gap-3 rounded-card border p-5",
            block.style === "NOTE"
              ? "border-border bg-muted"
              : "border-primary/30 bg-primary-soft",
          )}
        >
          <Icon
            size={20}
            weight={ICON_WEIGHT}
            aria-hidden
            className={cn(
              "mt-1 shrink-0",
              block.style === "TIP" ? "text-primary-strong" : "text-muted-foreground",
            )}
          />
          <span className="sr-only">{block.style === "NOTE" ? "Note: " : "Tip: "}</span>
          <Html html={block.html} />
        </aside>
      );
    }
    case "QUOTE":
      return (
        <blockquote className="border-l-2 border-primary pl-6">
          <Html
            html={block.html}
            className="font-display text-2xl leading-snug text-balance [&_p]:my-2"
          />
        </blockquote>
      );
  }
}

/** A checklist is the learner's to tick, for themselves; nothing is saved. */
function ListView({ block }: { block: ListBlock }) {
  const [ticked, setTicked] = useState<ReadonlySet<number>>(new Set());

  if (block.style === "CHECKLIST") {
    return (
      <ul className="max-w-reading space-y-2">
        {block.items.map((item, index) => {
          const done = ticked.has(index);
          const Icon = done ? CheckSquare : Square;
          return (
            <li key={`${String(index)}-${item}`}>
              <button
                type="button"
                role="checkbox"
                aria-checked={done}
                className="flex w-full items-start gap-3 rounded-control px-1 py-1 text-left text-reading focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                onClick={() => {
                  setTicked((current) => {
                    const next = new Set(current);
                    if (done) next.delete(index);
                    else next.add(index);
                    return next;
                  });
                }}
              >
                <Icon
                  size={22}
                  weight={done ? "fill" : ICON_WEIGHT}
                  aria-hidden
                  className={cn(
                    "mt-0.5 shrink-0",
                    done ? "text-primary" : "text-muted-foreground",
                  )}
                />
                <span className={cn(done && "text-muted-foreground line-through")}>
                  {item}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    );
  }

  const List = block.style === "NUMBERED" ? "ol" : "ul";
  return (
    <List
      className={cn(
        "max-w-reading space-y-2 pl-6 text-reading",
        block.style === "NUMBERED" ? "list-decimal" : "list-disc",
      )}
    >
      {block.items.map((item, index) => (
        <li key={`${String(index)}-${item}`}>{item}</li>
      ))}
    </List>
  );
}

function Figure({
  image,
  className,
  imageClassName,
}: {
  image: ImageBlock["images"][number];
  className?: string;
  imageClassName?: string;
}) {
  return (
    <figure className={className}>
      {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded file, served by the API rather than next/image */}
      <img
        src={image.url}
        alt={image.alt}
        loading="lazy"
        className={cn(
          "w-full rounded-card border border-border object-cover",
          imageClassName,
        )}
      />
      {image.caption ? (
        <figcaption className="pt-2 text-sm text-muted-foreground">
          {image.caption}
        </figcaption>
      ) : null}
    </figure>
  );
}

function Carousel({ images }: { images: ImageBlock["images"] }) {
  const [shown, setShown] = useState(0);
  const image = images[shown] ?? images[0];
  if (!image) return null;

  return (
    <div
      className="space-y-3"
      role="group"
      aria-roledescription="carousel"
      aria-label="Images"
    >
      <Figure image={image} imageClassName="aspect-video" />
      <div className="flex items-center justify-center gap-3">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Previous image"
          disabled={shown === 0}
          onClick={() => {
            setShown((current) => Math.max(0, current - 1));
          }}
        >
          <CaretLeft weight={ICON_WEIGHT} />
        </Button>
        <p className="text-sm text-muted-foreground tabular-nums" aria-live="polite">
          {shown + 1} of {images.length}
        </p>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Next image"
          disabled={shown === images.length - 1}
          onClick={() => {
            setShown((current) => Math.min(images.length - 1, current + 1));
          }}
        >
          <CaretRight weight={ICON_WEIGHT} />
        </Button>
      </div>
    </div>
  );
}

function ImageView({ block }: { block: ImageBlock }) {
  const [first] = block.images;
  if (!first) return null;

  switch (block.layout) {
    case "CENTERED":
      return <Figure image={first} className="mx-auto max-w-2xl" />;
    case "FULL_WIDTH":
      return <Figure image={first} />;
    case "BESIDE_TEXT_LEFT":
    case "BESIDE_TEXT_RIGHT":
      return (
        <div className="grid items-center gap-6 md:grid-cols-2">
          <Figure
            image={first}
            className={block.layout === "BESIDE_TEXT_RIGHT" ? "md:order-last" : undefined}
          />
          {block.html ? <Html html={block.html} /> : null}
        </div>
      );
    case "TEXT_ON_IMAGE":
      return (
        <figure className="relative overflow-hidden rounded-card">
          {/* eslint-disable-next-line @next/next/no-img-element -- an uploaded file, served by the API rather than next/image */}
          <img
            src={first.url}
            alt={first.alt}
            loading="lazy"
            className="aspect-video w-full object-cover"
          />
          {block.html ? (
            // A scrim under the words, so they read on any picture.
            <div className="absolute inset-0 flex items-end bg-gradient-to-t from-black/75 via-black/40 to-transparent p-6 sm:p-10">
              <Html html={block.html} className="text-white [&_h2]:text-white" />
            </div>
          ) : null}
        </figure>
      );
    case "CAROUSEL":
      return <Carousel images={block.images} />;
    case "GRID":
      return (
        <div
          className={cn(
            "grid gap-4",
            block.images.length === 2 && "sm:grid-cols-2",
            block.images.length === 3 && "sm:grid-cols-3",
            block.images.length >= 4 && "grid-cols-2 lg:grid-cols-4",
          )}
        >
          {block.images.map((image, index) => (
            <Figure
              key={`${String(index)}-${image.url}`}
              image={image}
              imageClassName="aspect-square"
            />
          ))}
        </div>
      );
  }
}

/** The page cut into parts at each Continue. */
function partsOf(blocks: readonly PageBlock[]): PageBlock[][] {
  const parts: PageBlock[][] = [[]];
  for (const block of blocks) {
    parts.at(-1)?.push(block);
    if (block.kind === "CONTINUE") parts.push([]);
  }
  return parts.filter((part) => part.length > 0);
}

/**
 * What a page still asks before it can be finished, for the player's footer.
 * DECISIONS 268.
 */
export type PageReadiness =
  { ready: true } | { ready: false; kind: "watch" | "end" | "time"; hint: string };

/** "nearly all", "half": how the builder names the share, said to a learner. */
function shareOf(percent: number | null): string {
  if (percent === 100) return "all";
  if (percent === 90) return "nearly all";
  if (percent === 50) return "half";
  return `${String(percent)}%`;
}

function watchHint(block: VideoBlock | AudioBlock, watched: number): string {
  const verb = block.kind === "VIDEO" ? "Watch" : "Listen to";
  const noun = block.kind === "VIDEO" ? "video" : "recording";
  return `${verb} ${shareOf(block.requiredPercent)} of the ${noun} to finish: ${formatClock(
    Math.min(watched, requiredWatchSeconds(block)),
  )} of ${formatClock(requiredWatchSeconds(block))}`;
}

export type UnitPageProps = {
  content: PageContent;
  title: string;
  completionCriteria: CompletionCriteria;
  /** See minimumReadSeconds. Zero finishes the page as soon as its end is seen. */
  minimumSeconds: number;
  /** Where each video or audio block got to last time, by block id. */
  blockPositions: Record<string, number>;
  /** How much of each the server has credited as watched, by block id. */
  blockWatched: Record<string, number>;
  /**
   * A `?t=` from a timestamped note, on the page's one video or audio block.
   * It wins over the saved position: whoever followed the link asked for
   * that second specifically.
   */
  seekTo: { blockId: string; seconds: number } | null;
  alreadyComplete: boolean;
  showTranscript: boolean;
  onPosition: (blockId: string, seconds: number, watched: number) => void;
  onComplete: () => void;
  /** Whenever what the page still asks changes. */
  onReadiness?: (readiness: PageReadiness) => void;
};

/**
 * A lesson page: its blocks in order (decision 213).
 *
 * **Continue.** Each Continue block ends a part; what follows stays out of
 * sight until it is pressed, and the next part is then brought into view. A
 * page somebody has finished opens with every part showing. Which parts were
 * open is not saved — coming back to a page half-read starts it from the top,
 * where the Continue buttons are quick to press again.
 *
 * **Finishing.** A page is ready to finish when its end has been seen, it
 * has been open for its minimum time, *and* every video or audio block with a
 * required percentage has been played through that far — the last two being
 * what the API checks (DECISIONS 268). The end is a sentinel after the last
 * part, watched with an IntersectionObserver. A page that finishes on reaching
 * its end then finishes by itself; one finished by hand — one that leads with
 * an embed — waits for Mark complete, which stays greyed out until then. What
 * is still missing is reported up (`onReadiness`) for the footer to say.
 */
export function UnitPage({
  content,
  title,
  completionCriteria,
  minimumSeconds,
  blockPositions,
  blockWatched,
  seekTo,
  alreadyComplete,
  showTranscript,
  onPosition,
  onComplete,
  onReadiness,
}: UnitPageProps) {
  const parts = useMemo(() => partsOf(content.blocks), [content.blocks]);
  const timed = useMemo(() => timedBlocksOf(content), [content]);
  const [openParts, setOpenParts] = useState(alreadyComplete ? parts.length : 1);
  const [reachedEnd, setReachedEnd] = useState(false);
  // Open long enough to have been read (minimumReadSeconds). Counted from when
  // the page appeared, not from when its end did, and a second at a time so
  // the footer can say how long is left.
  const [openFor, setOpenFor] = useState(0);
  const longEnough = alreadyComplete || openFor >= minimumSeconds;
  // What has been watched of each timed block, live, for the footer.
  const [watchedNow, setWatchedNow] = useState<Record<string, number>>(blockWatched);
  const partRefs = useRef<(HTMLDivElement | null)[]>([]);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const completed = useRef(alreadyComplete);

  // A timed block counts as played through if the server already credited it
  // that far, so coming back to a page does not ask for the video again.
  const [played, setPlayed] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        timed
          .filter(
            (block) =>
              alreadyComplete ||
              (blockWatched[block.id] ?? 0) >= requiredWatchSeconds(block),
          )
          .map((block) => block.id),
      ),
  );

  const markPlayed = useCallback((blockId: string) => {
    setPlayed((current) =>
      current.has(blockId) ? current : new Set(current).add(blockId),
    );
  }, []);

  const allOpen = openParts >= parts.length;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !allOpen || reachedEnd) return;

    /*
     * Anywhere in the window counts, with no margin held back at the bottom.
     * It used to leave out the bottom tenth, but the player's sticky footer
     * and its padding keep the end of a page about 90px above the bottom even
     * when it is scrolled all the way down. In a window taller than about
     * 900px that is inside the bottom tenth, so the end of any page taller
     * than the window could never be reached. A video lesson on a large
     * screen never finished, however much of it was watched. DECISIONS 271.
     */
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setReachedEnd(true);
        observer.disconnect();
      }
    });
    observer.observe(sentinel);
    return () => {
      observer.disconnect();
    };
  }, [allOpen, reachedEnd]);

  const everythingPlayed = timed.every((block) => played.has(block.id));

  useEffect(() => {
    if (longEnough) return;
    const timer = window.setInterval(() => {
      setOpenFor((seconds) => seconds + 1);
    }, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [longEnough]);

  const unwatched = timed.find((block) => !played.has(block.id));
  const readiness: PageReadiness = useMemo(() => {
    if (unwatched) {
      return {
        ready: false,
        kind: "watch",
        hint: watchHint(unwatched, watchedNow[unwatched.id] ?? 0),
      };
    }
    if (!reachedEnd) {
      return {
        ready: false,
        kind: "end",
        hint: "Read to the end of the page to finish this lesson",
      };
    }
    if (!longEnough) {
      return {
        ready: false,
        kind: "time",
        hint: `Keep reading: ${formatClock(minimumSeconds - openFor)} left before you can finish this lesson`,
      };
    }
    return { ready: true };
  }, [longEnough, minimumSeconds, openFor, reachedEnd, unwatched, watchedNow]);

  useEffect(() => {
    onReadiness?.(readiness);
  }, [onReadiness, readiness]);

  useEffect(() => {
    if (completed.current || completionCriteria.kind !== "REACHED_END") return;
    if (!reachedEnd || !everythingPlayed || !longEnough) return;
    completed.current = true;
    onComplete();
  }, [completionCriteria.kind, everythingPlayed, longEnough, onComplete, reachedEnd]);

  // Numbered dividers count up through the page, whichever part they are in.
  const dividerNumbers = useMemo(() => {
    const numbers = new Map<string, number>();
    for (const block of content.blocks) {
      if (block.kind === "DIVIDER" && block.style === "NUMBERED") {
        numbers.set(block.id, numbers.size + 1);
      }
    }
    return numbers;
  }, [content.blocks]);

  function renderBlock(block: PageBlock) {
    switch (block.kind) {
      case "TEXT":
        return <TextView block={block} />;
      case "LIST":
        return <ListView block={block} />;
      case "IMAGE":
        return <ImageView block={block} />;
      case "VIDEO":
      case "AUDIO": {
        const asked =
          seekTo?.blockId === block.id ? seekTo.seconds : (blockPositions[block.id] ?? 0);
        const credited = blockWatched[block.id] ?? 0;
        const free = !isMustWatch(block) || played.has(block.id);
        const common = {
          // A must-watch block resumes no further on than was watched: a place
          // saved after a skip (before DECISIONS 269) is not one to skip to.
          resumeAt: free ? asked : Math.min(asked, credited),
          watchedFrom: credited,
          alreadyComplete: played.has(block.id),
          onPosition: (seconds: number, watched: number) => {
            onPosition(block.id, seconds, watched);
          },
          onWatched: (watched: number) => {
            setWatchedNow((current) =>
              current[block.id] === watched
                ? current
                : { ...current, [block.id]: watched },
            );
          },
          onComplete: () => {
            markPlayed(block.id);
          },
        };
        return block.kind === "VIDEO" ? (
          <UnitVideo {...common} content={block} showTranscript={showTranscript} />
        ) : (
          <UnitAudio {...common} content={block} title={title} />
        );
      }
      case "PDF":
        return <UnitPdf content={block} />;
      case "EMBED":
        return <UnitEmbed content={block} title={title} />;
      case "DIVIDER":
        if (block.style === "NUMBERED") {
          return (
            <div className="flex items-center gap-4" role="separator">
              <span className="h-px flex-1 bg-border" />
              <span className="flex size-9 items-center justify-center rounded-full bg-primary text-sm font-medium text-primary-foreground tabular-nums">
                {dividerNumbers.get(block.id)}
              </span>
              <span className="h-px flex-1 bg-border" />
            </div>
          );
        }
        return <hr className="border-border" />;
      case "CONTINUE":
        return null;
      case "QUESTION":
        return <PracticeQuestion block={block} />;
      case "FLASHCARDS":
        return <FlashcardsView block={block} />;
      case "TABS":
        return <TabsView block={block} />;
      case "PROCESS":
        return <ProcessView block={block} />;
      case "LABELLED_GRAPHIC":
        return <LabelledGraphicView block={block} />;
      case "CHART":
        return <ChartView block={block} />;
    }
  }

  return (
    <div className="space-y-10">
      {parts.slice(0, openParts).map((part, partIndex) => {
        const last = part.at(-1);
        const gate = last?.kind === "CONTINUE" ? last : null;
        const waiting = gate !== null && partIndex === openParts - 1;

        return (
          <div
            key={part[0]?.id ?? partIndex}
            ref={(node) => {
              partRefs.current[partIndex] = node;
            }}
            // Where focus goes when Continue opens this part.
            tabIndex={-1}
            className="space-y-8 outline-none"
          >
            {part.map((block) => (
              <div key={block.id}>{renderBlock(block)}</div>
            ))}

            {waiting ? (
              <div className="flex justify-center border-t border-border pt-8">
                <Button
                  size="lg"
                  onClick={() => {
                    setOpenParts((current) => current + 1);
                    // After the render that adds it: then there is a part to
                    // scroll to and to move focus into.
                    window.requestAnimationFrame(() => {
                      const next = partRefs.current[partIndex + 1];
                      next?.scrollIntoView({ behavior: "smooth", block: "start" });
                      next?.focus({ preventScroll: true });
                    });
                  }}
                >
                  {gate.label}
                  <ArrowDown weight={ICON_WEIGHT} aria-hidden />
                </Button>
              </div>
            ) : null}
          </div>
        );
      })}

      {allOpen ? <div ref={sentinelRef} aria-hidden className="h-px" /> : null}
    </div>
  );
}
