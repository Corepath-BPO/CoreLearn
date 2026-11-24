"use client";

import { motion, useMotionValueEvent, useScroll, useTransform } from "motion/react";
import dynamic from "next/dynamic";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useMediaQuery } from "@/lib/use-media-query";

import { measureStages, type StageHold } from "./stage";

// three.js stays out of the first paint: it loads on the client after the
// page is up, and the page reads perfectly well before it arrives.
const StoryScene = dynamic(() => import("./story-scene"), { ssr: false });

const SceneReady = createContext(false);

/** Whether the particle scene is up. Until it is, the hero shows the flat mark in its place. */
export function useSceneReady(): boolean {
  return useContext(SceneReady);
}

/**
 * The landing page's stage.
 *
 * `night` is the story: a dark page with one particle scene fixed behind it,
 * which takes a new shape for every chapter (each `[data-stage]` element) as
 * you scroll. Then the page dawns — a band fades night into day, the scene
 * fades with it — and `day` closes on the light page the rest of the site
 * uses.
 */
export function Story({ night, day }: { night: ReactNode; day: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const dawn = useRef<HTMLDivElement>(null);
  const holds = useRef<StageHold[]>([]);
  const [ready, setReady] = useState(false);
  const wide = useMediaQuery("(min-width: 1024px) and (min-aspect-ratio: 1/1)");

  const { scrollY } = useScroll();
  const { scrollYProgress: daybreak } = useScroll({
    target: dawn,
    offset: ["start end", "end end"],
  });
  const sceneOpacity = useTransform(daybreak, [0, 0.85], [1, 0]);
  const [running, setRunning] = useState(true);
  useMotionValueEvent(sceneOpacity, "change", (value) => {
    setRunning(value > 0.01);
  });

  // Where each chapter sits on the page, re-measured whenever anything moves it.
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    function measure() {
      if (element) holds.current = measureStages(element);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    // `clip` rather than `hidden`: hidden would make this the scroll container
    // and stop every pinned chapter inside it from sticking.
    <div ref={root} className="relative isolate overflow-x-clip">
      {/* The night sky, under everything. The day half covers it with its own ground. */}
      <div data-theme="dark" aria-hidden className="absolute inset-0 bg-background" />

      <motion.div
        aria-hidden
        style={{ opacity: sceneOpacity }}
        className="pointer-events-none fixed inset-0 z-0"
      >
        <div className="aurora absolute inset-0" />
        <StoryScene
          scrollY={scrollY}
          holds={holds}
          layout={wide ? "wide" : "narrow"}
          running={running}
          onReady={() => {
            setReady(true);
          }}
        />
      </motion.div>

      <SceneReady value={ready}>
        <div data-theme="dark" data-night className="relative z-10 text-foreground">
          {night}
        </div>
        <div
          ref={dawn}
          aria-hidden
          className="relative z-10 h-[50vh] bg-linear-to-b from-transparent to-background"
        />
        <div className="relative z-10 bg-background">{day}</div>
      </SceneReady>
    </div>
  );
}
