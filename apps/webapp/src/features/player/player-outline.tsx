"use client";

import Link from "next/link";
import type { CourseOutline } from "@corelearn/contracts";

import { UnitStatusIcon } from "@corelearn/ui/components/unit-status-icon";
import { formatDuration } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

/**
 * The outline rail beside the player.
 *
 * A locked unit is rendered as a disabled item rather than a link, and says
 * why — a link that goes nowhere is worse than one that is visibly not
 * available yet.
 */
export function PlayerOutline({
  outline,
  courseSlug,
  currentUnitId,
  onNavigate,
}: {
  outline: CourseOutline;
  courseSlug: string;
  currentUnitId: string;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Course outline" className="space-y-5">
      {outline.sections.map((section, sectionIndex) => (
        <div key={section.id}>
          <h2 className="px-2 pb-1.5 text-xs font-medium text-muted-foreground">
            {sectionIndex + 1}. {section.title}
          </h2>
          <ul className="space-y-0.5">
            {section.units.map((unit) => {
              const current = unit.id === currentUnitId;
              const locked = unit.status === "locked";

              const body = (
                <>
                  <UnitStatusIcon type={unit.type} state={unit.status} size={18} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{unit.title}</span>
                    <span className="block text-xs text-muted-foreground tabular-nums">
                      {formatDuration(unit.estimatedMinutes)}
                    </span>
                  </span>
                </>
              );

              const className = cn(
                "flex w-full items-center gap-2.5 rounded-control px-2 py-2 text-left transition-colors duration-150",
                current && "bg-primary-soft text-primary-soft-foreground",
                !current && !locked && "hover:bg-muted",
                locked && "cursor-not-allowed opacity-60",
              );

              return (
                <li key={unit.id}>
                  {locked ? (
                    <span
                      className={className}
                      aria-disabled
                      title="Finish the lesson before this one to unlock it"
                    >
                      {body}
                    </span>
                  ) : (
                    <Link
                      href={`/learn/${courseSlug}/${unit.id}` as never}
                      onClick={onNavigate}
                      aria-current={current ? "page" : undefined}
                      className={className}
                    >
                      {body}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}
