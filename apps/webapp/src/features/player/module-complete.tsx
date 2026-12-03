"use client";

import Link from "next/link";
import type { RefObject } from "react";
import { ArrowRight, Check } from "@phosphor-icons/react/dist/ssr";
import type { CourseOutline } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { formatDuration } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import { countWord, modulesOf } from "@/features/course/outline-progress";

/**
 * Between two modules: the one just finished, where the course stands, and
 * what the next one holds. DECISIONS 273.
 *
 * Shown in the player when Next lesson would cross into a new module, in
 * place of the lesson; Start goes on into the next module's first lesson.
 */
export function ModuleComplete({
  outline,
  finished,
  courseSlug,
  titleRef,
  onStartNext,
}: {
  outline: CourseOutline;
  /** The module just finished, 0-based. */
  finished: number;
  courseSlug: string;
  titleRef: RefObject<HTMLHeadingElement | null>;
  onStartNext: () => void;
}) {
  const modules = modulesOf(outline);
  const done = modules[finished];
  const next = modules[finished + 1];
  const nextSection = outline.sections[finished + 1];
  // The module just finished counts as done even before the outline catches up.
  const doneCount = modules.filter(
    (entry, index) =>
      index === finished || (entry.total > 0 && entry.done === entry.total),
  ).length;
  const left = modules.length - doneCount;

  return (
    <main className="flex flex-1 justify-center px-4 pt-14 pb-18 sm:px-8">
      <div className="flex w-full max-w-205 flex-col items-center gap-7 text-center">
        <span
          aria-hidden
          className="flex size-19 items-center justify-center rounded-full bg-primary text-primary-foreground"
        >
          <Check size={38} weight="bold" />
        </span>

        <div className="flex flex-col gap-2">
          {done ? (
            <p className="text-sm font-semibold text-primary-strong">
              Module {done.number} · {done.title}
            </p>
          ) : null}
          <h1
            ref={titleRef}
            tabIndex={-1}
            className="font-display text-[clamp(2.125rem,4vw,3rem)] leading-[1.08] font-semibold tracking-[-0.02em] outline-none"
          >
            Module complete
          </h1>
          <p className="text-lg text-foreground/80">
            That is {doneCount} of {modules.length} modules done.{" "}
            {left > 0 ? `${countWord(left, true)} to go.` : "Every module is done."}
          </p>
        </div>

        <ol
          aria-label="Modules"
          className="grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,10.625rem),1fr))] gap-2.5 text-left"
        >
          {modules.map((entry, index) => {
            const isDone =
              index === finished || (entry.total > 0 && entry.done === entry.total);
            const upNext = index === finished + 1;
            return (
              <li
                key={entry.id}
                className={cn(
                  "flex flex-col gap-1 rounded-card border p-3.5",
                  isDone && "border-primary/40 bg-primary-soft",
                  upNext && "border-primary bg-card",
                  !isDone && !upNext && "border-border bg-card",
                )}
              >
                <span
                  className={cn(
                    "text-xs font-bold",
                    isDone || upNext
                      ? "text-primary-strong"
                      : "font-semibold text-muted-foreground",
                  )}
                >
                  Module {entry.number}
                  {isDone ? " · Done" : upNext ? " · Up next" : ""}
                </span>
                <span className="font-semibold">{entry.title}</span>
              </li>
            );
          })}
        </ol>

        {next && nextSection ? (
          <section
            aria-labelledby="next-module-heading"
            className="flex w-full flex-col gap-3.5 rounded-hero border border-border bg-card px-6 py-5.5 text-left"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="flex flex-col">
                <span className="text-[13px] font-semibold text-muted-foreground">
                  Next up · Module {next.number}
                </span>
                <h2
                  id="next-module-heading"
                  className="font-display text-2xl font-semibold"
                >
                  {next.title}
                </h2>
              </div>
              <span className="text-muted-foreground">
                {next.total} {next.total === 1 ? "lesson" : "lessons"} ·{" "}
                {formatDuration(next.minutes)}
              </span>
            </div>
            <ol className="flex flex-col gap-0.5">
              {nextSection.units.map((unit, index) => (
                <li
                  key={unit.id}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-card px-2.5 py-1.5",
                    index === 0 && "bg-primary-soft",
                  )}
                >
                  <span
                    className={cn(
                      "w-5.5 tabular-nums",
                      index === 0
                        ? "font-bold text-primary-strong"
                        : "text-muted-foreground",
                    )}
                  >
                    {index + 1}
                  </span>
                  <span className={cn("flex-1", index === 0 && "font-semibold")}>
                    {unit.title}
                  </span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {formatDuration(unit.estimatedMinutes)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}

        <div className="flex flex-wrap justify-center gap-3">
          <Button
            size="lg"
            className="h-13 px-6.5 text-[17px] font-bold"
            onClick={onStartNext}
          >
            {next ? `Start Module ${String(next.number)}` : "Go on"}
            <ArrowRight weight="bold" aria-hidden />
          </Button>
          <Button size="lg" variant="outline" className="h-13" asChild>
            <Link href={`/courses/${courseSlug}` as never}>Back to the course home</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
