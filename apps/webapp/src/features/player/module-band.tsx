"use client";

import { CheckCircle } from "@phosphor-icons/react/dist/ssr";
import type { CourseOutline } from "@corelearn/contracts";

import { lessonTotals, modulesOf } from "@/features/course/outline-progress";

/**
 * The end of a module, said on the first lesson of the next one: a band above
 * the lesson, not a screen of its own between them (plan COR-5 P8). The
 * learner pressed Next to go on, so going on is what happens.
 */
export function ModuleBand({
  outline,
  finished,
}: {
  outline: CourseOutline;
  /** The module just finished, 0-based. */
  finished: number;
}) {
  const modules = modulesOf(outline);
  const done = modules[finished];
  if (!done) return null;

  const totals = lessonTotals(outline);

  return (
    <div
      role="status"
      className="border-b border-primary/20 bg-primary-soft text-primary-soft-foreground"
    >
      <p className="mx-auto flex max-w-260 items-center gap-2 px-4 py-2.5 text-sm sm:px-8">
        <CheckCircle size={18} weight="fill" aria-hidden className="shrink-0" />
        <span className="min-w-0 truncate">
          <span className="font-semibold">
            Module {done.number}, <em>{done.title}</em>, done
          </span>
          <span className="hidden sm:inline">
            {" · "}
            {done.number} of {modules.length} modules · {totals.percent}% of the course
          </span>
        </span>
      </p>
    </div>
  );
}
