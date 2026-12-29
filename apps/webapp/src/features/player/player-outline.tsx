"use client";

import Link from "next/link";
import { Lock, PlayCircle } from "@phosphor-icons/react/dist/ssr";
import type { CourseOutline } from "@corelearn/contracts";

import { UnitStatusIcon } from "@corelearn/ui/components/unit-status-icon";
import { formatDuration } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { modulesOf } from "@/features/course/outline-progress";

/**
 * The course's contents, module by module, in the player's Contents drawer.
 *
 * A locked lesson is rendered as a disabled item rather than a link, and says
 * why — a link that goes nowhere is worse than one that is visibly not
 * available yet.
 */
export function PlayerOutline({
  outline,
  courseSlug,
  currentUnitId,
  hereLabel,
  onNavigate,
}: {
  outline: CourseOutline;
  courseSlug: string;
  currentUnitId: string;
  /** Under the lesson on screen: "You are here · part 1 of 2". */
  hereLabel: string;
  onNavigate?: (unitId: string) => void;
}) {
  const modules = modulesOf(outline);

  return (
    <nav aria-label="Course contents" className="flex flex-col gap-4">
      {outline.sections.map((section, sectionIndex) => {
        const counts = modules[sectionIndex];
        return (
          <section key={section.id} className="flex flex-col gap-0.5">
            <h2 className="flex items-baseline justify-between gap-2 px-2 pt-1 pb-1.5 text-[13px] font-semibold text-muted-foreground">
              <span>
                Module {sectionIndex + 1} · {section.title}
              </span>
              {counts ? (
                <span className="font-medium whitespace-nowrap">
                  {counts.total} {counts.total === 1 ? "lesson" : "lessons"} ·{" "}
                  {formatDuration(counts.minutes)}
                </span>
              ) : null}
            </h2>
            <ul className="flex flex-col gap-0.5">
              {section.units.map((unit) => {
                const current = unit.id === currentUnitId;
                const locked = unit.status === "locked";
                const minutes = (
                  <span className="shrink-0 text-[13px] text-muted-foreground tabular-nums">
                    {formatDuration(unit.estimatedMinutes)}
                  </span>
                );

                if (current) {
                  return (
                    <li key={unit.id}>
                      <span
                        aria-current="page"
                        className="flex min-h-12 items-center gap-3 rounded-card bg-primary-soft px-2.5 py-1.5"
                      >
                        <PlayCircle
                          size={20}
                          weight={ICON_WEIGHT}
                          aria-hidden
                          className="shrink-0 text-primary-strong"
                        />
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="font-semibold">{unit.title}</span>
                          <span className="text-xs font-semibold text-primary-strong">
                            {hereLabel}
                          </span>
                        </span>
                        {minutes}
                      </span>
                    </li>
                  );
                }

                if (locked) {
                  return (
                    <li key={unit.id}>
                      <span
                        aria-disabled
                        title="Finish the lesson before this one to unlock it"
                        className="flex min-h-12 cursor-not-allowed items-center gap-3 rounded-card px-2.5 py-1.5 opacity-60"
                      >
                        <Lock
                          size={20}
                          weight={ICON_WEIGHT}
                          aria-hidden
                          className="shrink-0 text-muted-foreground"
                        />
                        <span className="min-w-0 flex-1">
                          {unit.title}
                          <span className="sr-only">, locked</span>
                        </span>
                        {minutes}
                      </span>
                    </li>
                  );
                }

                return (
                  <li key={unit.id}>
                    <Link
                      href={`/learn/${courseSlug}/${unit.id}` as never}
                      onClick={() => {
                        onNavigate?.(unit.id);
                      }}
                      className="flex min-h-12 items-center gap-3 rounded-card px-2.5 py-1.5 transition-colors duration-150 hover:bg-muted"
                    >
                      <UnitStatusIcon type={unit.type} state={unit.status} size={20} />
                      <span className="min-w-0 flex-1">{unit.title}</span>
                      {minutes}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </nav>
  );
}
