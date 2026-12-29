"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { useTenant } from "@corelearn/api-client";

import { PortalContainerContext } from "@corelearn/ui/hooks/use-portal-container";
import {
  brandTokenEntries,
  DARK_SURFACES,
  DEFAULT_BRAND,
  deriveBrandTokens,
} from "@corelearn/ui/lib/brand";

import { useStageBars } from "@/features/player/use-stage-bars";

/**
 * Full screen for a lesson's video, with the lesson's own controls in it.
 * DECISIONS 326.
 *
 * What goes full screen is this element, round the whole lesson, and never
 * the video alone: a browser draws the full-screen element and nothing else,
 * so anything outside it — Next, Contents, Notes — would be gone. It sits in
 * the course's layout rather than in the lesson, because each lesson is a
 * route of its own and a full-screen element taken off the page ends full
 * screen: this one is still there after Next.
 *
 * An iPhone can make nothing but a bare video full screen, in Apple's own
 * player, with none of our controls and no must-watch limit. There, and
 * wherever else a browser refuses, the stage fills the window instead.
 */
export type StageMode = "normal" | "fullscreen" | "window";

type LessonStageContext = {
  mode: StageMode;
  /** The video whose Full screen button was pressed. */
  blockId: string | null;
  enter: (blockId: string) => void;
  /** `toTop` when moving on: the page left behind is not the one coming back. */
  exit: (options?: { toTop?: boolean }) => void;
  /** The video on the stage, and how the one there says so. */
  video: HTMLVideoElement | null;
  setVideo: (video: HTMLVideoElement | null) => void;
  /** Keeps the bars showing until the returned function is called. */
  holdBars: () => () => void;
  barsShown: boolean;
  ended: boolean;
  /** "Lesson 4", while it loads. */
  headingTo: string | null;
  setHeadingTo: (label: string) => void;
};

const StageContext = createContext<LessonStageContext | null>(null);

export function useLessonStage(): LessonStageContext {
  const stage = useContext(StageContext);
  if (!stage) throw new Error("useLessonStage needs a LessonStage above it.");
  return stage;
}

/** Keeps the bars showing while `on`. */
export function useHoldBars(on: boolean) {
  const { holdBars } = useLessonStage();
  useEffect(() => (on ? holdBars() : undefined), [holdBars, on]);
}

function canGoFullScreen(element: HTMLElement): boolean {
  // Missing on an iPhone, whatever the types say.
  return document.fullscreenEnabled && "requestFullscreen" in element;
}

export function LessonStage({ children }: { children: ReactNode }) {
  const [element, setElement] = useState<HTMLDivElement | null>(null);
  const [mode, setMode] = useState<StageMode>("normal");
  const [blockId, setBlockId] = useState<string | null>(null);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [holds, setHolds] = useState(0);
  const [headingTo, setHeadingTo] = useState<string | null>(null);
  /** Where the page was scrolled to, for coming back to it. */
  const scrolledTo = useRef(0);
  const on = mode !== "normal";

  const holdBars = useCallback(() => {
    setHolds((count) => count + 1);
    return () => {
      setHolds((count) => count - 1);
    };
  }, []);
  const { shown: barsShown, ended } = useStageBars({
    stage: element,
    video,
    active: on,
    held: holds > 0,
  });

  useEffect(() => {
    if (!element) return;
    // However it ends: our button, Escape, or the browser's own way out.
    function onChange() {
      const full = document.fullscreenElement === element;
      setMode((current) =>
        full ? "fullscreen" : current === "fullscreen" ? "normal" : current,
      );
    }
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
    };
  }, [element]);

  const enter = useCallback(
    (block: string) => {
      if (!element) return;
      scrolledTo.current = window.scrollY;
      setBlockId(block);
      if (!canGoFullScreen(element)) {
        setMode("window");
        return;
      }
      element.requestFullscreen().catch(() => {
        // Refused, by a page this one is inside, say.
        setMode("window");
      });
    },
    [element],
  );

  const exit = useCallback(
    ({ toTop = false }: { toTop?: boolean } = {}) => {
      if (toTop) scrolledTo.current = 0;
      if (element && document.fullscreenElement === element) {
        document.exitFullscreen().catch(() => undefined);
      } else setMode("normal");
    },
    [element],
  );

  // The page behind keeps still, and comes back where it was: it is shorter
  // while the video covers it, which loses its place.
  useLayoutEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = "";
    };
  }, [on]);
  const wasOn = useRef(false);
  useLayoutEffect(() => {
    if (wasOn.current && !on) window.scrollTo({ top: scrolledTo.current });
    wasOn.current = on;
  }, [on]);

  // The stage is dark in either theme, and the organisation's colour on the
  // page was worked out for the page's theme (BrandTheme), so it is worked
  // out again for this one.
  const brandColor = useTenant().data?.brandColor;
  const brandStyle = useMemo(
    () =>
      on && brandColor && brandColor.toLowerCase() !== DEFAULT_BRAND
        ? (Object.fromEntries(
            brandTokenEntries(deriveBrandTokens(brandColor, DARK_SURFACES)),
          ) as CSSProperties)
        : undefined,
    [brandColor, on],
  );

  const value = useMemo<LessonStageContext>(
    () => ({
      mode,
      blockId,
      enter,
      exit,
      video,
      setVideo,
      holdBars,
      barsShown,
      ended,
      headingTo,
      setHeadingTo,
    }),
    [barsShown, blockId, ended, enter, exit, headingTo, holdBars, mode, video],
  );

  return (
    <StageContext.Provider value={value}>
      <PortalContainerContext.Provider value={element}>
        <div
          ref={setElement}
          id="lesson-stage"
          data-theme={on ? "dark" : undefined}
          data-bars={on ? (barsShown ? "shown" : "hidden") : undefined}
          role={on ? "region" : undefined}
          aria-label={on ? "Lesson video" : undefined}
          style={brandStyle}
          className={
            on
              ? // The bars' heights, which the playback bar and the notices
                // over the picture stand clear of. And focus rings at full
                // strength: at half they are lost over a light picture.
                "group/stage fixed inset-0 z-50 h-dvh overflow-hidden overscroll-contain bg-[#0b0d09] text-foreground [--lesson-bar:calc(6.75rem+env(safe-area-inset-bottom))] [--playback-bar:5.5rem] min-[30rem]:[--playback-bar:2.75rem] sm:[--lesson-bar:calc(4.5rem+env(safe-area-inset-bottom))] [&_:focus-visible]:ring-ring"
              : undefined
          }
        >
          {children}
        </div>
      </PortalContainerContext.Provider>
    </StageContext.Provider>
  );
}
