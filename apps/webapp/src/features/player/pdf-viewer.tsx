"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import {
  CaretLeft,
  CaretRight,
  CornersIn,
  CornersOut,
  Minus,
  Plus,
} from "@phosphor-icons/react/dist/ssr";

import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";

/**
 * The pdf.js viewer itself. Only ever reached through the lazy boundary in
 * unit-pdf.tsx.
 *
 * The worker is pointed at the copy inside the installed pdfjs-dist rather
 * than a CDN: a CDN build that drifts from the installed version fails with an
 * unhelpful version-mismatch error, and it would put lesson content behind a
 * third party.
 */
pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

/** The zoom steps, as a share of the page's ordinary width. */
const ZOOMS = [50, 75, 100, 125, 150, 200] as const;
const MIN_ZOOM = 50;
const MAX_ZOOM = 200;
/** A page's ordinary width on a wide screen, in CSS pixels. */
const PAGE_WIDTH = 760;
/** Room either side of the page inside the viewer. */
const GUTTER = 48;

const TOOL =
  "inline-flex size-10 items-center justify-center rounded-lg text-[#e8ece3] transition-colors hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent focus-visible:ring-[3px] focus-visible:ring-ring/60 focus-visible:outline-none";

/**
 * A page's thumbnail, drawn only once it scrolls near the rail's window: a
 * long PDF would otherwise draw every page at once before the first showed.
 */
function Thumb({
  pageNumber,
  current,
  onSelect,
}: {
  pageNumber: number;
  current: boolean;
  onSelect: (page: number) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [near, setNear] = useState(pageNumber <= 6);

  useEffect(() => {
    const node = ref.current;
    if (near || !node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, [near]);

  useEffect(() => {
    if (current) ref.current?.scrollIntoView({ block: "nearest" });
  }, [current]);

  return (
    <button
      ref={ref}
      type="button"
      aria-label={`Page ${String(pageNumber)}`}
      aria-current={current ? "page" : undefined}
      onClick={() => {
        onSelect(pageNumber);
      }}
      className="group flex w-24 flex-col items-center gap-1.5 rounded-md focus-visible:outline-none"
    >
      <span
        className={cn(
          "block w-23 overflow-hidden rounded-sm bg-white outline-2 outline-offset-3 transition-[outline-color]",
          current
            ? "outline-primary"
            : "outline-transparent group-hover:outline-white/30 group-focus-visible:outline-ring",
        )}
      >
        {near ? (
          <Page
            pageNumber={pageNumber}
            width={92}
            renderTextLayer={false}
            renderAnnotationLayer={false}
            loading={<span className="block aspect-[8.5/11] w-23 bg-white" />}
          />
        ) : (
          <span className="block aspect-[8.5/11] w-23 bg-white" />
        )}
      </span>
      <span
        className={cn(
          "text-xs font-semibold tabular-nums",
          current ? "text-primary" : "text-[#a3ac99]",
        )}
      >
        {pageNumber}
      </span>
    </button>
  );
}

export default function PdfViewer({
  fileUrl,
  pageCount,
  fill = false,
}: {
  fileUrl: string;
  pageCount: number;
  /** On a screen of its own: as tall as the window has room for. */
  fill?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);
  /*
   * The file's own count, once it has loaded. The block's count is what the
   * author was told, and it can be wrong: asking pdf.js for a page the file
   * does not have throws, and takes the lesson down with it. So nothing asks
   * for a page until the file has said how many it has.
   */
  const [loadedPages, setLoadedPages] = useState<number | null>(null);
  const pages = loadedPages ?? pageCount;
  const [page, setPage] = useState(1);
  /*
   * Until the learner chooses, the page's shape does. A page wider than it is
   * tall is a slide: it opens whole, because one cut off at the bottom has to
   * be scrolled inside a page that also scrolls. A tall page is a document:
   * whole, its print is too small to read, and stretched across a wide window
   * it is a few words a line, so it opens at its ordinary width, 100%.
   */
  const [zoom, setZoom] = useState<number | "auto" | "page" | "fit">("auto");
  const [viewWidth, setViewWidth] = useState(PAGE_WIDTH + GUTTER);
  const [viewHeight, setViewHeight] = useState(0);
  /** The page's width over its height, once it has been drawn. */
  const [aspect, setAspect] = useState<number | null>(null);
  const [fullScreen, setFullScreen] = useState(false);
  const stageRef = useRef<HTMLElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);

  // The page is sized to the room it has, so it is measured, not guessed.
  useEffect(() => {
    const node = viewRef.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setViewWidth(entry.contentRect.width);
      setViewHeight(entry.contentRect.height);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const onChange = () => {
      setFullScreen(document.fullscreenElement === stageRef.current);
    };
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
    };
  }, []);

  const goTo = useCallback(
    (target: number) => {
      setPage(Math.min(pages, Math.max(1, target)));
      viewRef.current?.scrollTo({ top: 0 });
    },
    [pages],
  );

  const room = Math.max(160, viewWidth - GUTTER);
  const ordinary = Math.min(PAGE_WIDTH, room);
  // The widest the page can be with all of it in view; the width it has when
  // its shape or the room's height is not known yet.
  const whole =
    aspect && viewHeight > 0
      ? Math.max(160, Math.min(room, Math.floor(viewHeight * aspect)))
      : room;
  const mode = zoom === "auto" ? (aspect !== null && aspect > 1 ? "page" : 100) : zoom;
  const width =
    mode === "fit" ? room : mode === "page" ? whole : Math.round((ordinary * mode) / 100);
  const single = pages <= 1;
  const shownZoom = Math.round((width / ordinary) * 100);

  if (error) {
    return (
      <div
        className="rounded-[20px] border border-border bg-card px-6 py-12 text-center"
        role="alert"
      >
        <p className="text-sm font-medium">This PDF could not be displayed</p>
        <p className="mt-1 text-sm text-muted-foreground">{error}</p>
        <p className="mt-3 text-sm">
          <a
            href={fileUrl}
            download
            className="text-primary-strong underline underline-offset-4"
          >
            Download it instead
          </a>
        </p>
      </div>
    );
  }

  return (
    <section
      ref={stageRef}
      aria-label="PDF viewer"
      className={cn(
        "relative flex overflow-hidden border border-border bg-[#0b0d09] max-md:flex-col",
        fullScreen
          ? "h-dvh rounded-none"
          : fill
            ? // What is left under the player's header, the heading and above
              // its footer.
              "h-[max(26rem,calc(100dvh_-_15.5rem))] rounded-[20px]"
            : "h-[min(780px,78dvh)] rounded-[20px]",
      )}
    >
      <Document
        file={fileUrl}
        loading={<Skeleton className="m-auto h-[70%] w-[min(560px,80%)]" />}
        onLoadSuccess={(document) => {
          setLoadedPages(document.numPages);
          setPage((current) => Math.min(current, Math.max(1, document.numPages)));
        }}
        onLoadError={(loadError) => {
          setError(loadError.message);
        }}
        className="flex min-h-0 min-w-0 flex-1"
      >
        <nav
          aria-label="Pages"
          className={cn(
            "hidden w-37 shrink-0 flex-col items-center gap-3.5 overflow-y-auto border-r border-white/5 bg-[#101309] py-4",
            // One page has nothing to choose between.
            !single && "md:flex",
          )}
        >
          {Array.from({ length: loadedPages ?? 0 }, (_, index) => (
            <Thumb
              key={index + 1}
              pageNumber={index + 1}
              current={index + 1 === page}
              onSelect={goTo}
            />
          ))}
        </nav>

        <div
          ref={viewRef}
          className={cn(
            "relative flex min-w-0 flex-1 flex-col items-center overflow-auto px-6 pt-5",
            single ? "pb-5" : "pb-20",
          )}
        >
          <Page
            pageNumber={page}
            width={width}
            onLoadSuccess={(loaded) => {
              if (loaded.originalHeight > 0) {
                setAspect(loaded.originalWidth / loaded.originalHeight);
              }
            }}
            loading={<Skeleton className="aspect-[8.5/11] w-full max-w-2xl" />}
            className="shrink-0 shadow-[0_24px_60px_rgb(0_0_0/0.55)]"
          />
        </div>
      </Document>

      {/* Over the empty corner beside the page on a wide screen. A phone's page
          fills the width, so there the controls are a row above it. */}
      <div
        role="toolbar"
        aria-label="Zoom"
        className="flex items-center gap-0.5 border-white/10 bg-[#1a1e16]/95 p-1 text-[#e8ece3] max-md:order-first max-md:shrink-0 max-md:justify-center max-md:border-b md:absolute md:top-4 md:right-4 md:rounded-xl md:border md:shadow-overlay"
      >
        <button
          type="button"
          className={TOOL}
          aria-label="Zoom out"
          disabled={shownZoom <= MIN_ZOOM}
          onClick={() => {
            const below = [...ZOOMS].reverse().find((value) => value < shownZoom);
            setZoom(below ?? MIN_ZOOM);
          }}
        >
          <Minus size={18} weight="bold" aria-hidden />
        </button>
        <span
          aria-live="polite"
          className="min-w-13 text-center text-sm font-semibold tabular-nums"
        >
          {shownZoom}%
        </span>
        <button
          type="button"
          className={TOOL}
          aria-label="Zoom in"
          disabled={shownZoom >= MAX_ZOOM}
          onClick={() => {
            const above = ZOOMS.find((value) => value > shownZoom);
            setZoom(above ?? MAX_ZOOM);
          }}
        >
          <Plus size={18} weight="bold" aria-hidden />
        </button>
        <span aria-hidden className="mx-1 h-5.5 w-px bg-white/15" />
        <button
          type="button"
          aria-pressed={mode === "fit"}
          className={cn(
            TOOL,
            "w-auto px-2.5 text-sm font-semibold",
            mode === "fit" && "bg-white/10",
          )}
          onClick={() => {
            setZoom(mode === "fit" ? "page" : "fit");
          }}
        >
          Fit width
        </button>
        <button
          type="button"
          className={TOOL}
          aria-label={fullScreen ? "Leave full screen" : "Full screen"}
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void stageRef.current?.requestFullscreen();
          }}
        >
          {fullScreen ? (
            <CornersIn size={18} weight={ICON_WEIGHT} aria-hidden />
          ) : (
            <CornersOut size={18} weight={ICON_WEIGHT} aria-hidden />
          )}
        </button>
      </div>

      <div
        role="toolbar"
        aria-label="Pages"
        className={cn(
          "absolute bottom-5 left-1/2 -translate-x-1/2 items-center gap-1 rounded-full border border-white/10 bg-[#1a1e16]/95 p-1 text-[#e8ece3] shadow-overlay md:left-[calc(50%+4.625rem)]",
          single ? "hidden" : "flex",
        )}
      >
        <button
          type="button"
          className={cn(TOOL, "rounded-full")}
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => {
            goTo(page - 1);
          }}
        >
          <CaretLeft size={18} weight="bold" aria-hidden />
        </button>
        <span
          aria-live="polite"
          className="min-w-19 text-center text-sm font-semibold tabular-nums"
        >
          {page} <span className="font-medium text-[#a3ac99]">/ {pages}</span>
        </span>
        <button
          type="button"
          className={cn(TOOL, "rounded-full")}
          aria-label="Next page"
          disabled={page >= pages}
          onClick={() => {
            goTo(page + 1);
          }}
        >
          <CaretRight size={18} weight="bold" aria-hidden />
        </button>
      </div>
    </section>
  );
}
