"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import {
  ArrowRight,
  Browser,
  CaretLeft,
  CaretRight,
  CheckSquare,
  Clock,
  DownloadSimple,
  FilePdf,
  FileText,
  Headphones,
  Play,
  Square,
  VideoCamera,
} from "@phosphor-icons/react/dist/ssr";
import {
  requiredWatchSeconds,
  timedBlocksOf,
  type AudioBlock,
  type ImageBlock,
  type ListBlock,
  type PageBlock,
  type PageContent,
  type PdfBlock,
  type TextBlock,
  type VideoBlock,
} from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { formatDuration } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import {
  ChartView,
  FlashcardsView,
  LabelledGraphicView,
  ProcessView,
  TabsView,
} from "@/features/player/interactive-blocks";
import {
  PART_LABEL,
  gatesOf,
  partTitle,
  type LessonPart,
  type PartKind,
} from "@/features/player/lesson-parts";
import { Html } from "@/features/player/page-html";
import { PracticeQuestion } from "@/features/player/practice-question";
import {
  Callout,
  ShapedText,
  StepCards,
  TermCards,
} from "@/features/player/reading-blocks";
import { leadOf, plainTermsOf } from "@/features/player/text-shapes";
import { UnitAudio } from "@/features/player/unit-audio";
import { UnitEmbed } from "@/features/player/unit-embed";
import { UnitPdf } from "@/features/player/unit-pdf";
import { UnitVideo } from "@/features/player/unit-video";

function TextView({ block, html }: { block: TextBlock; html?: string }) {
  const body = html ?? block.html;
  switch (block.style) {
    case "PLAIN":
      return <ShapedText html={body} />;
    case "TWO_COLUMN":
      return <Html html={body} className="max-w-none md:columns-2 md:gap-10" />;
    case "NOTE":
    case "TIP":
      return <Callout tone={block.style} html={body} />;
    case "QUOTE":
      return (
        <blockquote className="border-l-2 border-primary pl-6">
          <Html
            html={body}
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

  // Numbered steps, and term-and-meaning lists, as cards. DECISIONS 274.
  if (block.style === "NUMBERED" && block.items.length > 1) {
    return <StepCards items={[...block.items]} asHtml={false} />;
  }
  const terms = block.style === "BULLETED" ? plainTermsOf(block.items) : null;
  if (terms) return <TermCards items={terms} asHtml={false} />;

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

/**
 * Whether the part on screen lets the learner go on, for the player's footer.
 * Only a must-watch video or recording holds anyone back: text and PDFs go
 * on at once. DECISIONS 273.
 */
export type PartReadiness =
  | { ready: true }
  /** `here`: what is waiting is on this part, not one before it. */
  | { ready: false; hint: string; here: boolean };

function percentOf(watched: number, block: VideoBlock | AudioBlock): number {
  return Math.floor(
    (Math.min(watched, block.durationSeconds) / block.durationSeconds) * 100,
  );
}

function watchHint(block: VideoBlock | AudioBlock, watched: number): string {
  const verb = block.kind === "VIDEO" ? "Watch" : "Listen to";
  const noun = block.kind === "VIDEO" ? "video" : "recording";
  const required = block.requiredPercent ?? 0;
  const toGo = Math.max(1, required - percentOf(watched, block));
  return `${verb} ${String(required)}% of the ${noun} to go on · ${String(toGo)}% to go`;
}

const PART_ICON: Record<PartKind, typeof FileText> = {
  reading: FileText,
  video: VideoCamera,
  audio: Headphones,
  pdf: FilePdf,
  embed: Browser,
};

/** A small rounded label, in the band above a part's title. */
export function Chip({
  children,
  tone = "plain",
  className,
}: {
  children: ReactNode;
  tone?: "plain" | "lesson" | "watch";
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[13px] font-semibold",
        tone === "lesson" && "bg-primary-soft font-bold text-primary-strong",
        tone === "watch" && "bg-warning-soft text-warning-foreground",
        tone === "plain" && "border border-border bg-muted",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** That a video or recording has to be played, and how much of it. */
export function MustWatchChip({
  block,
  className,
}: {
  block: VideoBlock | AudioBlock;
  className?: string;
}) {
  return (
    <Chip tone="watch" className={className}>
      Must {block.kind === "VIDEO" ? "watch" : "hear"} {block.requiredPercent}% · no
      skipping ahead
    </Chip>
  );
}

/** Where a part's title goes, so changing part can move focus to it. */
type TitleRef = RefObject<HTMLHeadingElement | null>;

/**
 * The band at the top of a reading or PDF part: where it is in the course,
 * the lesson's title, and the text's opening paragraph set large.
 */
function PartBand({
  chips,
  title,
  titleRef,
  lead,
  aside,
}: {
  chips: ReactNode;
  title: string;
  titleRef: TitleRef;
  lead?: string | null;
  aside?: ReactNode;
}) {
  return (
    <section className="border-b border-border bg-card">
      <div className="mx-auto flex w-full max-w-260 flex-wrap items-end justify-between gap-x-8 gap-y-4 px-4 pt-6 pb-6 sm:px-8 sm:pt-7 sm:pb-7">
        <div className="flex min-w-0 flex-[999_1_30rem] flex-col gap-3">
          <div className="flex flex-wrap gap-2">{chips}</div>
          <h1
            ref={titleRef}
            tabIndex={-1}
            className="max-w-205 font-display text-[clamp(1.75rem,3.2vw,2.5rem)] leading-[1.08] font-semibold tracking-[-0.02em] text-balance outline-none"
          >
            {title}
          </h1>
          {lead ? (
            <div
              className="max-w-180 text-lg leading-[1.55] text-pretty text-foreground/80 [&_strong]:text-foreground"
              dangerouslySetInnerHTML={{ __html: lead }}
            />
          ) : null}
        </div>
        {aside}
      </div>
    </section>
  );
}

/** The top of a video, recording or embed part: compact, so it fits above the fold. */
function PartHeading({
  label,
  title,
  titleRef,
  badge,
}: {
  label: ReactNode;
  title: string;
  titleRef: TitleRef;
  badge?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <h1
          ref={titleRef}
          tabIndex={-1}
          className="font-display text-[clamp(1.5rem,3vw,1.875rem)] leading-tight font-semibold tracking-[-0.01em] text-balance outline-none"
        >
          {title}
        </h1>
      </div>
      {badge}
    </div>
  );
}

/**
 * The top of a video part: one row from `md` up, so the picture gets the rest
 * of the window. A title too long for it is cut short on screen only.
 */
function VideoHeading({
  label,
  title,
  titleRef,
  badge,
}: {
  label: ReactNode;
  title: string;
  titleRef: TitleRef;
  badge?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 md:h-10 md:flex-nowrap">
      <p className="shrink-0 text-sm text-muted-foreground">{label}</p>
      <h1
        ref={titleRef}
        tabIndex={-1}
        title={title}
        className="font-display text-[22px] leading-tight font-semibold tracking-[-0.01em] outline-none max-md:order-last max-md:basis-full max-md:text-balance md:min-w-0 md:flex-1 md:truncate"
      >
        {title}
      </h1>
      {badge}
    </div>
  );
}

/** The file a PDF part shows, by name when its address has one. */
function fileNameOf(url: string): string | null {
  const last = url.split(/[?#]/)[0]?.split("/").at(-1) ?? "";
  try {
    const name = decodeURIComponent(last);
    return /\.pdf$/i.test(name) ? name : null;
  } catch {
    return null;
  }
}

function PdfFileCard({ block }: { block: PdfBlock }) {
  const name = fileNameOf(block.fileUrl);
  return (
    <div className="flex max-w-110 min-w-0 items-center gap-3 rounded-card border border-border bg-card px-3 py-2">
      <span
        aria-hidden
        className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-destructive/40 bg-destructive/15 text-destructive"
      >
        <FilePdf size={20} weight={ICON_WEIGHT} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate font-semibold">{name ?? "PDF document"}</span>
        <span className="text-[13px] text-muted-foreground">
          {block.pageCount} {block.pageCount === 1 ? "page" : "pages"}
        </span>
      </span>
      {block.downloadable ? (
        <Button variant="outline" size="sm" asChild className="shrink-0">
          <a href={block.fileUrl} download>
            <DownloadSimple weight={ICON_WEIGHT} aria-hidden />
            Download
          </a>
        </Button>
      ) : null}
    </div>
  );
}

/**
 * Where a video or recording starts, read once, as its part comes on screen.
 * The place it got to keeps moving while it plays; the players seek to the
 * place they are given, so handing them each new second would pull them back.
 */
function ResumeOnce({
  at,
  children,
}: {
  at: number;
  children: (at: number) => ReactNode;
}) {
  const [first] = useState(at);
  return children(first);
}

export type UnitPageProps = {
  content: PageContent;
  /** The page cut into its screens (`partsOf`), shared with the player's footer. */
  parts: readonly LessonPart[];
  /** The part on screen. */
  part: number;
  title: string;
  /** "Lesson 3 of 9". */
  lessonLabel: string;
  estimatedMinutes: number;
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
  /** Somebody who builds courses, previewing: nothing holds them back. */
  preview: boolean;
  /** The video in full screen, by block id: nothing else on the page shows. */
  stagedBlockId: string | null;
  onPosition: (blockId: string, seconds: number, watched: number) => void;
  onGoToPart: (part: number) => void;
  /** Whenever whether the part on screen lets the learner go on changes. */
  onReadiness?: (readiness: PartReadiness, part: number) => void;
};

/**
 * A lesson page, one screen at a time. DECISIONS 273 and 280.
 *
 * **Parts.** A lesson is one screen unless its author split it (`partsOf`).
 * The player decides which part is on screen and moves between them; this
 * draws it. A reading part gets a band with the lesson's title and its opening
 * paragraph, then everything in it in order — text set with cards where it
 * reads as cards, videos, recordings, PDFs and embeds where they were put —
 * and a card pointing to the part after it. A part that is one video,
 * recording or embed gets the screen to itself under a compact heading; one
 * that is a PDF gets the viewer.
 *
 * **Going on.** A part with a must-watch video or recording lets the learner
 * on once that much of it has been played — what the API checks too
 * (DECISIONS 268). Every other part lets them on at once: there is no timer
 * and no reading to the end any more.
 *
 * **Finishing.** Pressing Next on the last part finishes the lesson, once
 * everything that has to be watched has been (COR-5 Q2 = A, DECISIONS 323).
 * The player does that; this page only says whether the part lets them on.
 */
export function UnitPage({
  content,
  parts,
  part,
  title,
  lessonLabel,
  estimatedMinutes,
  blockPositions,
  blockWatched,
  seekTo,
  alreadyComplete,
  preview,
  stagedBlockId,
  onPosition,
  onGoToPart,
  onReadiness,
}: UnitPageProps) {
  const timed = useMemo(() => timedBlocksOf(content), [content]);
  // What has been watched of each timed block, live, for the footer — and so
  // a video left for the part before it comes back where it was.
  const [watchedNow, setWatchedNow] = useState<Record<string, number>>(blockWatched);
  const [positionsNow, setPositionsNow] = useState<Record<string, number>>({});
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const lastPart = Math.max(0, parts.length - 1);
  const current = parts[Math.min(part, lastPart)];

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
    setPlayed((currentSet) =>
      currentSet.has(blockId) ? currentSet : new Set(currentSet).add(blockId),
    );
  }, []);

  // Changing part moves focus to its title, so a screen reader starts there.
  const shownPart = useRef(part);
  useEffect(() => {
    if (shownPart.current === part) return;
    shownPart.current = part;
    titleRef.current?.focus({ preventScroll: true });
  }, [part]);

  const unwatchedHere = gatesOf(current).find((block) => !played.has(block.id));
  // Only reachable by coming back to a lesson half-done: an earlier part's
  // video still to watch, found from the last one.
  const unwatchedElsewhere =
    part >= lastPart ? timed.find((block) => !played.has(block.id)) : undefined;
  const elsewherePart = unwatchedElsewhere
    ? parts.findIndex((candidate) =>
        candidate.blocks.some((block) => block.id === unwatchedElsewhere.id),
      )
    : -1;

  const readiness: PartReadiness = useMemo(() => {
    if (unwatchedHere) {
      return {
        ready: false,
        here: true,
        hint: watchHint(unwatchedHere, watchedNow[unwatchedHere.id] ?? 0),
      };
    }
    if (unwatchedElsewhere && elsewherePart >= 0) {
      const noun = unwatchedElsewhere.kind === "VIDEO" ? "video" : "recording";
      return {
        ready: false,
        here: false,
        hint: `Part ${String(elsewherePart + 1)} has a ${noun} to finish before this lesson is done`,
      };
    }
    return { ready: true };
  }, [elsewherePart, unwatchedElsewhere, unwatchedHere, watchedNow]);

  // Said with the part it is about, so a report from the part before is
  // never taken for this one's.
  const shownIndex = Math.min(part, lastPart);
  useEffect(() => {
    onReadiness?.(preview ? { ready: true } : readiness, shownIndex);
  }, [onReadiness, preview, readiness, shownIndex]);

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

  function renderMedia(block: VideoBlock | AudioBlock) {
    const alone = current?.kind === "video";
    const credited = blockWatched[block.id] ?? 0;
    const asked =
      positionsNow[block.id] ??
      (seekTo?.blockId === block.id ? seekTo.seconds : (blockPositions[block.id] ?? 0));
    const watchedSoFar = Math.max(credited, watchedNow[block.id] ?? 0);
    const free = block.requiredPercent === null || played.has(block.id);
    const common = {
      // A must-watch block resumes no further on than was watched: a place
      // saved after a skip (before DECISIONS 269) is not one to skip to.
      resumeAt: free ? asked : Math.min(asked, watchedSoFar),
      watchedFrom: watchedSoFar,
      alreadyComplete: played.has(block.id),
      onPosition: (seconds: number, watched: number) => {
        // To the second is close enough, and keeps this from redrawing the
        // page on every frame of a video.
        setPositionsNow((currentMap) =>
          Math.abs((currentMap[block.id] ?? -1) - seconds) < 1
            ? currentMap
            : { ...currentMap, [block.id]: seconds },
        );
        onPosition(block.id, seconds, watched);
      },
      onWatched: (watched: number) => {
        setWatchedNow((currentMap) =>
          currentMap[block.id] === watched
            ? currentMap
            : { ...currentMap, [block.id]: watched },
        );
      },
      onComplete: () => {
        markPlayed(block.id);
      },
    };
    return (
      <ResumeOnce at={common.resumeAt}>
        {(resumeAt) =>
          block.kind === "VIDEO" ? (
            <UnitVideo
              {...common}
              resumeAt={resumeAt}
              content={block}
              showTranscript
              showWatchedLine={!alone}
              staged={stagedBlockId === block.id}
              // Edge to edge on a phone, where every pixel of it counts.
              className={
                alone && stagedBlockId === null
                  ? "max-sm:-mx-4 max-sm:w-[calc(100%+2rem)] max-sm:rounded-none"
                  : undefined
              }
            />
          ) : (
            <UnitAudio {...common} resumeAt={resumeAt} content={block} title={title} />
          )
        }
      </ResumeOnce>
    );
  }

  function renderBlock(block: PageBlock, textHtml?: string) {
    switch (block.kind) {
      case "TEXT":
        return <TextView block={block} html={textHtml} />;
      case "LIST":
        return <ListView block={block} />;
      case "IMAGE":
        return <ImageView block={block} />;
      case "VIDEO":
      case "AUDIO":
        return renderMedia(block);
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

  if (!current) return null;

  const index = Math.min(part, lastPart);
  const partCount = parts.length;
  const partWord =
    partCount > 1 ? `Part ${String(index + 1)} of ${String(partCount)} · ` : "";
  const KindIcon = PART_ICON[current.kind];
  const next = parts[index + 1];

  const chips = (
    <>
      <Chip tone="lesson">{lessonLabel}</Chip>
      <Chip>
        <KindIcon
          size={14}
          weight={ICON_WEIGHT}
          aria-hidden
          className="text-muted-foreground"
        />
        {partWord}
        {PART_LABEL[current.kind]}
      </Chip>
      {index === 0 ? (
        <Chip>
          <Clock
            size={14}
            weight={ICON_WEIGHT}
            aria-hidden
            className="text-muted-foreground"
          />
          {formatDuration(estimatedMinutes)}
        </Chip>
      ) : null}
    </>
  );

  const nextCard = next ? (
    <NextPartCard
      part={next}
      number={index + 2}
      of={partCount}
      isLast={index + 1 === lastPart}
      onGo={() => {
        onGoToPart(index + 1);
      }}
    />
  ) : null;

  if (current.kind === "reading") {
    // The text's opening paragraph goes in the band, set large, when the part
    // opens with plain text that opens with a paragraph; a heading repeating
    // the title the band already shows is dropped first.
    const [first] = current.blocks;
    const split =
      first?.kind === "TEXT" && first.style === "PLAIN"
        ? leadOf(first.html, title)
        : null;

    return (
      <div className="flex flex-1 flex-col">
        {stagedBlockId === null ? (
          <PartBand
            chips={chips}
            title={title}
            titleRef={titleRef}
            lead={split?.lead ?? undefined}
          />
        ) : null}
        <div className="mx-auto flex w-full max-w-260 flex-col gap-8 px-4 pt-11 pb-16 sm:px-8">
          {current.blocks.map((block, blockIndex) => {
            if (blockIndex === 0 && split) {
              return split.rest.trim() ? (
                <div key={block.id} className={cn(stagedBlockId !== null && "hidden")}>
                  {renderBlock(block, split.rest)}
                </div>
              ) : null;
            }
            return (
              <div
                key={block.id}
                className={cn(
                  // No wider than lets the whole frame sit between the
                  // player's header and footer.
                  block.kind === "VIDEO" &&
                    "mx-auto w-full max-w-[max(24rem,calc((100dvh_-_11rem)_*_16_/_9))]",
                  // Behind the video in full screen: out of the way of Tab too.
                  stagedBlockId !== null && stagedBlockId !== block.id && "hidden",
                )}
              >
                {renderBlock(block)}
              </div>
            );
          })}
          {stagedBlockId === null ? nextCard : null}
        </div>
      </div>
    );
  }

  if (current.kind === "pdf") {
    const block = current.blocks[0];
    if (block?.kind !== "PDF") return null;
    return (
      // No band: the document is what the screen is for, so the heading is a
      // line above it and the viewer takes the rest of the window.
      <div className="mx-auto flex w-full max-w-350 flex-1 flex-col gap-3 px-4 pt-4 pb-6 sm:px-8">
        <PartHeading
          label={
            <>
              <span className="font-semibold text-foreground">{lessonLabel}</span> ·{" "}
              {partWord}
              {PART_LABEL[current.kind]}
            </>
          }
          title={title}
          titleRef={titleRef}
          badge={<PdfFileCard block={block} />}
        />
        <UnitPdf content={block} fill />
      </div>
    );
  }

  // A video, a recording or an embed: the screen is theirs.
  const media = current.blocks[0];
  const mustWatch =
    (media?.kind === "VIDEO" || media?.kind === "AUDIO") && media.requiredPercent !== null
      ? media
      : null;

  const label = (
    <>
      <span className="font-semibold text-foreground">{lessonLabel}</span> · {partWord}
      {PART_LABEL[current.kind]}
    </>
  );
  const badge =
    mustWatch && !played.has(mustWatch.id) ? <MustWatchChip block={mustWatch} /> : null;
  const isVideo = current.kind === "video";
  const Heading = isVideo ? VideoHeading : PartHeading;

  return (
    <div
      className={cn(
        "flex flex-1 justify-center px-4 pt-4 sm:px-8",
        isVideo ? "pb-3.5" : "pb-8 sm:pt-5",
      )}
    >
      <div
        className={cn(
          "flex w-full flex-col gap-3",
          current.kind === "audio"
            ? "max-w-3xl"
            : isVideo
              ? // As wide as the window's height lets a 16:9 frame be. 14rem is
                // everything above and below the picture: the header 64px, 16
                // of space, the heading 40, 12 to the picture, 14 under it, the
                // footer 76 and the two lines beside them. In a window too
                // short for that, a phone held sideways say, it is 36rem and
                // the page scrolls: any narrower and the title has no room.
                "max-w-[min(100rem,max(36rem,calc((100dvh_-_14rem)_*_16_/_9)))]"
              : "max-w-300",
        )}
      >
        {stagedBlockId === null ? (
          <Heading label={label} title={title} titleRef={titleRef} badge={badge} />
        ) : null}
        {current.blocks.map((block) => (
          <div key={block.id}>{renderBlock(block)}</div>
        ))}
        {current.kind === "embed" ? nextCard : null}
      </div>
    </div>
  );
}

/** The card at the end of a part, pointing to the part after it. */
function NextPartCard({
  part,
  number,
  of,
  isLast,
  onGo,
}: {
  part: LessonPart;
  number: number;
  of: number;
  isLast: boolean;
  onGo: () => void;
}) {
  const [gate] = gatesOf(part);
  const first = part.blocks[0];
  const KindIcon = PART_ICON[part.kind];

  let meta: string = PART_LABEL[part.kind];
  if (gate) {
    meta = `${gate.kind === "VIDEO" ? "Watch" : "Listen to"} at least ${String(
      gate.requiredPercent,
    )}% to ${isLast ? "finish the lesson" : "go on"}`;
  } else if (first?.kind === "VIDEO" || first?.kind === "AUDIO") {
    meta = `${PART_LABEL[part.kind]} · ${formatDuration(Math.max(1, Math.round(first.durationSeconds / 60)))}`;
  } else if (first?.kind === "PDF") {
    meta = `PDF · ${String(first.pageCount)} ${first.pageCount === 1 ? "page" : "pages"}`;
  }

  return (
    <button
      type="button"
      onClick={onGo}
      className="group flex w-full flex-wrap items-center gap-5 rounded-hero border border-primary/40 bg-primary-soft p-3.5 text-left transition-colors hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
    >
      {part.kind === "video" ? (
        <span
          aria-hidden
          className="flex aspect-video w-44 shrink-0 items-center justify-center rounded-card border border-border bg-[#0b0d09]"
        >
          <span className="flex size-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Play size={16} weight="fill" />
          </span>
        </span>
      ) : (
        <span
          aria-hidden
          className="flex size-16 shrink-0 items-center justify-center rounded-card border border-border bg-card text-primary-strong"
        >
          <KindIcon size={28} weight={ICON_WEIGHT} />
        </span>
      )}
      <span className="flex min-w-0 flex-[1_1_16rem] flex-col gap-0.5">
        <span className="text-[13px] font-bold text-primary-strong">
          Next in this lesson · Part {number} of {of}
        </span>
        <span className="font-display text-[21px] font-semibold">{partTitle(part)}</span>
        <span className="text-sm text-muted-foreground">{meta}</span>
      </span>
      <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 px-2 font-bold text-primary-strong">
        Go to it
        <ArrowRight
          size={18}
          weight="bold"
          aria-hidden
          className="transition-transform group-hover:translate-x-0.5"
        />
      </span>
    </button>
  );
}
