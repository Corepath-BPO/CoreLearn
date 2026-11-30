"use client";

import Link from "next/link";
import {
  Certificate,
  Clock,
  ListChecks,
  ListNumbers,
  PlayCircle,
} from "@phosphor-icons/react/dist/ssr";
import {
  useCourse,
  useCourseOutline,
  useEnrollmentForCourse,
} from "@corelearn/api-client";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@corelearn/ui/components/accordion";
import { Button } from "@corelearn/ui/components/button";
import { DueBadge } from "@corelearn/ui/components/due-badge";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { ProgressBar } from "@corelearn/ui/components/progress-bar";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { UnitStatusIcon } from "@corelearn/ui/components/unit-status-icon";
import { ErrorIllustration } from "@corelearn/ui/components/illustrations";
import { formatDuration, formatUnitCount } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { toDate } from "@/lib/dates";

function Fact({
  icon: Icon,
  children,
}: {
  icon: typeof Clock;
  children: React.ReactNode;
}) {
  return (
    <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
      <Icon size={16} weight={ICON_WEIGHT} aria-hidden />
      {children}
    </span>
  );
}

/**
 * Course overview.
 *
 * The primary action changes with state — Start, Continue or Review — and
 * always points at the exact unit the learner would land on, so there is never
 * a second decision between "open the course" and "open the lesson".
 */
export function CourseOverview({ slug }: { slug: string }) {
  const course = useCourse(slug);
  const enrollment = useEnrollmentForCourse(slug);
  const outline = useCourseOutline(course.data?.id ?? "");

  if (course.isPending) {
    return (
      <div className="space-y-6" aria-busy>
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-5 w-full max-w-reading" />
        <Skeleton className="h-11 w-40" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  }

  if (course.error || !course.data) {
    return (
      <EmptyState
        illustration={<ErrorIllustration />}
        title="That course could not be found"
        body={course.error?.message ?? "It may have been archived since you last saw it."}
        action={
          <Button asChild>
            <Link href="/learning">Back to my learning</Link>
          </Button>
        }
      />
    );
  }

  const detail = course.data;
  const enrolled = enrollment.data ?? null;
  const isComplete = enrolled?.enrollment.status === "COMPLETED";
  const started = (enrolled?.enrollment.progressPercent ?? 0) > 0;

  const firstUnitId = outline.data?.sections.flatMap((s) => s.units)[0]?.id ?? null;
  const targetUnitId = enrolled?.nextUnitId ?? firstUnitId;

  const actionLabel = isComplete
    ? "Review course"
    : started
      ? "Continue lesson"
      : "Start course";

  return (
    <>
      <PageHeader
        title={detail.title}
        description={detail.summary}
        above={
          <nav className="text-sm text-muted-foreground">
            <Link
              href="/learning"
              className="text-primary-strong underline-offset-4 hover:underline"
            >
              My learning
            </Link>
            <span className="px-1.5">/</span>
            {detail.category}
          </nav>
        }
        actions={
          targetUnitId ? (
            <Button size="lg" asChild>
              <Link href={`/learn/${detail.slug}/${targetUnitId}` as never}>
                <PlayCircle weight={ICON_WEIGHT} />
                {actionLabel}
              </Link>
            </Button>
          ) : null
        }
      />

      <div className="grid gap-8 pt-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pb-5">
            <Fact icon={Clock}>{formatDuration(detail.estimatedMinutes)}</Fact>
            <Fact icon={ListChecks}>{formatUnitCount(detail.unitCount)}</Fact>
            {detail.certificateTemplateId ? (
              <Fact icon={Certificate}>Certificate on completion</Fact>
            ) : null}
            {/* So a locked lesson below is not a surprise. DECISIONS 267. */}
            {detail.lessonsInOrder ? (
              <Fact icon={ListNumbers}>Lessons open in order</Fact>
            ) : null}
            {enrolled ? (
              <DueBadge due={toDate(enrolled.enrollment.dueAt)} completed={isComplete} />
            ) : null}
          </div>

          {detail.description ? (
            <div
              className="max-w-reading pb-8 text-reading [&_p]:my-4"
              // Authored in the course builder.
              dangerouslySetInnerHTML={{ __html: detail.description }}
            />
          ) : null}

          <h2 className="pb-3 font-display text-2xl">What is in it</h2>

          {outline.isPending ? (
            <div className="space-y-2" aria-busy>
              {[0, 1, 2].map((row) => (
                <Skeleton key={row} className="h-14 w-full rounded-card" />
              ))}
            </div>
          ) : outline.data ? (
            <Accordion
              type="multiple"
              defaultValue={outline.data.sections.map((section) => section.id)}
              className="rounded-card border border-border bg-card"
            >
              {outline.data.sections.map((section, sectionIndex) => (
                <AccordionItem
                  key={section.id}
                  value={section.id}
                  className="px-4 last:border-b-0"
                >
                  <AccordionTrigger className="hover:no-underline">
                    <span className="flex flex-1 items-baseline justify-between gap-4 pr-2">
                      <span className="font-medium">
                        {sectionIndex + 1}. {section.title}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatUnitCount(section.units.length)}
                      </span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>
                    <ul className="space-y-0.5 pb-2">
                      {section.units.map((unit) => {
                        const locked = unit.status === "locked";
                        const row = (
                          <>
                            <UnitStatusIcon
                              type={unit.type}
                              state={unit.status}
                              size={18}
                            />
                            <span className="min-w-0 flex-1 truncate text-sm">
                              {unit.title}
                            </span>
                            <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                              {formatDuration(unit.estimatedMinutes)}
                            </span>
                          </>
                        );
                        const className = cn(
                          "flex items-center gap-3 rounded-control px-2 py-2",
                          locked ? "opacity-60" : "hover:bg-muted",
                        );

                        return (
                          <li key={unit.id}>
                            {locked ? (
                              <span
                                className={className}
                                aria-disabled
                                title="Finish the lesson before this one to unlock it"
                              >
                                {row}
                              </span>
                            ) : (
                              <Link
                                href={`/learn/${detail.slug}/${unit.id}` as never}
                                className={className}
                              >
                                {row}
                              </Link>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          ) : null}
        </div>

        <aside className="space-y-6">
          {enrolled ? (
            <div className="rounded-card border border-border bg-card p-5">
              <h2 className="pb-3 font-display text-lg">Your progress</h2>
              <ProgressBar
                value={enrolled.enrollment.progressPercent}
                label={`${detail.title} progress`}
                minutesRemaining={enrolled.enrollment.minutesRemaining}
              />
              {enrolled.nextUnitTitle ? (
                <p className="mt-4 text-sm text-muted-foreground">
                  Next up:{" "}
                  <span className="text-foreground">{enrolled.nextUnitTitle}</span>
                </p>
              ) : null}
            </div>
          ) : (
            <div className="rounded-card border border-border bg-card p-5">
              <h2 className="font-display text-lg">Not enrolled yet</h2>
              <p className="mt-2 text-sm text-pretty text-muted-foreground">
                You can still read what is in it. Enrolling from the catalog puts it in My
                learning.
              </p>
            </div>
          )}

          {detail.prerequisiteCourseIds.length > 0 ? (
            <div className="rounded-card border border-warning-foreground/25 bg-warning-soft p-5">
              <h2 className="font-display text-lg text-warning-foreground">
                Finish these first
              </h2>
              <p className="mt-2 text-sm text-pretty text-warning-foreground">
                {formatUnitCount(detail.prerequisiteCourseIds.length).replace(
                  "lesson",
                  "course",
                )}{" "}
                unlock this one.
              </p>
            </div>
          ) : null}
        </aside>
      </div>
    </>
  );
}
