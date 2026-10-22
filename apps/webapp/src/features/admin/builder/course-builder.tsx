"use client";

import Link from "next/link";
import { useState } from "react";
import { flushSync } from "react-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowSquareOut,
  CheckCircle,
  Info,
  Warning,
} from "@phosphor-icons/react/dist/ssr";
import {
  useAdminCourse,
  useArchiveCourse,
  useAllCourseCategories,
  usePublishCheck,
  usePublishCourse,
} from "@corelearn/api-client";
import type {
  CourseDetail,
  CourseStatus,
  PublishIssue,
  Unit,
} from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import {
  formatDuration,
  formatRelativeDay,
  formatUnitCount,
} from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import { HomeError } from "@/features/home/home-error";
import { BuilderOutline } from "@/features/admin/builder/builder-outline";
import { CourseSettings } from "@/features/admin/builder/course-settings";
import { QuizEditor } from "@/features/admin/builder/quiz-editor";
import { UnitEditor } from "@/features/admin/builder/unit-editor";

const STATUS_TONE: Record<CourseStatus, "default" | "secondary" | "outline"> = {
  PUBLISHED: "default",
  DRAFT: "secondary",
  ARCHIVED: "outline",
};

const STATUS_LABEL: Record<CourseStatus, string> = {
  PUBLISHED: "Published",
  DRAFT: "Draft",
  ARCHIVED: "Archived",
};

function BuilderSkeleton() {
  return (
    <div className="space-y-4" aria-busy>
      <Skeleton className="h-9 w-1/2" />
      <Skeleton className="h-5 w-1/3" />
      <Skeleton className="h-64 w-full max-w-3xl rounded-card" />
    </div>
  );
}

/** The course in five lines, so nobody has to open Settings to check one. */
function CourseAtAGlance({
  course,
  onOpenSettings,
}: {
  course: CourseDetail;
  /** Null on the Settings tab, which is already where it would go. */
  onOpenSettings: (() => void) | null;
}) {
  const rows = [
    {
      label: "Lessons",
      value:
        course.unitCount === 0
          ? "None yet"
          : `${formatUnitCount(course.unitCount)} in ${String(course.sections.length)} ${
              course.sections.length === 1 ? "section" : "sections"
            }`,
    },
    {
      label: "Length",
      value: course.estimatedMinutes > 0 ? formatDuration(course.estimatedMinutes) : "—",
    },
    { label: "Category", value: course.category },
    {
      label: "Who can take it",
      value:
        course.visibility === "CATALOG"
          ? "Anyone, from the catalogue"
          : "Only people it is assigned to",
    },
    {
      label: "Certificate",
      value: course.certificateTemplateId === null ? "None" : "Awarded on finishing",
    },
    { label: "Last changed", value: formatRelativeDay(new Date(course.updatedAt)) },
  ];

  return (
    <section
      aria-labelledby="at-a-glance"
      // Beside the outline only. Stacked above it on a narrower screen it
      // pushed the lessons down the page, and Settings says the same things.
      className="hidden rounded-card border border-border bg-card p-4 xl:block"
    >
      <div className="flex items-center justify-between gap-2 pb-2">
        <h2 id="at-a-glance" className="font-medium">
          This course
        </h2>
        {onOpenSettings ? (
          <Button variant="ghost" size="sm" className="-mr-2" onClick={onOpenSettings}>
            Edit settings
          </Button>
        ) : null}
      </div>
      <dl className="divide-y divide-border text-sm">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-4 py-2">
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd className="text-right font-medium">{row.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/**
 * The pre-publish checklist.
 *
 * Blocking items first, because a warning read before a blocker wastes the
 * reader's attention on the thing that was not stopping them. Each item says
 * what is wrong in the author's own terms rather than naming a rule.
 */
/** What each kind of issue's button says; where it goes is the builder's to decide. */
const FIX_LABELS: Record<PublishIssue["code"], string> = {
  NO_SUMMARY: "Write it",
  NO_COVER_IMAGE: "Add one",
  EMPTY_SECTION: "Show me",
  EMPTY_UNIT: "Open the lesson",
  QUIZ_WITHOUT_CORRECT_ANSWER: "Open the quiz",
};

function PublishPanel({
  courseId,
  onFix,
}: {
  courseId: string;
  /** Takes the author to the thing that needs fixing. */
  onFix: (issue: PublishIssue) => void;
}) {
  const check = usePublishCheck(courseId);

  if (check.isPending) return <Skeleton className="h-28 w-full rounded-card" />;
  if (!check.data) return null;

  const { issues, canPublish } = check.data;
  const blocking = issues.filter((issue) => issue.blocking);
  const warnings = issues.filter((issue) => !issue.blocking);

  if (issues.length === 0) {
    return (
      <div className="flex items-start gap-3 rounded-card border border-primary bg-primary-soft p-4">
        <CheckCircle
          size={20}
          weight="fill"
          aria-hidden
          className="mt-0.5 shrink-0 text-primary-strong"
        />
        <div>
          <p className="font-medium">Ready to publish</p>
          <p className="pt-0.5 text-sm text-muted-foreground">
            Nothing on the checklist. Publishing makes it visible to learners.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-card border p-4",
        canPublish
          ? "border-border bg-card"
          : "border-warning-foreground/30 bg-warning-soft",
      )}
    >
      <p className="pb-3 font-medium">
        {canPublish
          ? `${String(warnings.length)} thing${warnings.length === 1 ? "" : "s"} worth fixing`
          : `${String(blocking.length)} thing${blocking.length === 1 ? "" : "s"} to fix before publishing`}
      </p>

      <ul className="space-y-2">
        {[...blocking, ...warnings].map((issue) => (
          <li
            key={`${issue.code}-${issue.unitId ?? issue.sectionId ?? "course"}`}
            className="flex gap-3"
          >
            <span
              aria-hidden
              className={cn(
                "mt-0.5 shrink-0",
                issue.blocking ? "text-warning-foreground" : "text-muted-foreground",
              )}
            >
              {issue.blocking ? (
                <Warning size={16} weight={ICON_WEIGHT} />
              ) : (
                <Info size={16} weight={ICON_WEIGHT} />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm text-pretty">
                {issue.message}
                {!issue.blocking ? (
                  <span className="text-muted-foreground">{" Not blocking."}</span>
                ) : null}
              </p>
              <button
                type="button"
                className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary-strong underline-offset-4 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                onClick={() => {
                  onFix(issue);
                }}
              >
                {FIX_LABELS[issue.code]}
                <ArrowRight size={14} weight={ICON_WEIGHT} aria-hidden />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

type Tab = "outline" | "settings";

/**
 * The course builder.
 *
 * Outline and settings are tabs rather than one long page: building the
 * outline is a session of its own and the settings are a form you fill once,
 * so putting them together would mean scrolling past the wrong one every time.
 */
export function CourseBuilder({ courseId }: { courseId: string }) {
  const course = useAdminCourse(courseId);
  const check = usePublishCheck(courseId);
  const categories = useAllCourseCategories();
  const publishCourse = usePublishCourse(courseId);
  const archiveCourse = useArchiveCourse(courseId);

  const [tab, setTab] = useState<Tab>("outline");
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [editingQuiz, setEditingQuiz] = useState<{ id: string; title: string } | null>(
    null,
  );
  if (course.isPending) return <BuilderSkeleton />;

  if (course.error || !course.data) {
    return (
      <HomeError
        error={course.error ?? new Error("That course is not here.")}
        onRetry={() => void course.refetch()}
        title="This course could not load"
      />
    );
  }

  const data = course.data;
  const canPublish = check.data?.canPublish ?? false;

  /**
   * Shows a tab and brings one thing on it into view. The tab is rendered
   * before the element is looked for, so it is there to find.
   */
  function reveal(nextTab: Tab, elementId: string) {
    flushSync(() => {
      setTab(nextTab);
    });
    const element = document.getElementById(elementId);
    if (!element) return;

    element.scrollIntoView({ behavior: "smooth", block: "center" });
    if (element.matches("input, textarea, button, select")) {
      element.focus({ preventScroll: true });
      return;
    }
    // Not something to type into: lit up for a moment so the eye finds it.
    element.classList.add("ring-2", "ring-primary");
    window.setTimeout(() => {
      element.classList.remove("ring-2", "ring-primary");
    }, 1600);
  }

  /** Where each checklist button goes: the field, the section, or the lesson. */
  function goToFix(issue: PublishIssue) {
    switch (issue.code) {
      case "NO_SUMMARY":
        reveal("settings", "course-summary");
        return;
      case "NO_COVER_IMAGE":
        reveal("settings", "course-cover-field");
        return;
      case "EMPTY_SECTION":
        reveal(
          "outline",
          issue.sectionId ? `section-${issue.sectionId}` : "add-first-section",
        );
        return;
      case "EMPTY_UNIT":
      case "QUIZ_WITHOUT_CORRECT_ANSWER": {
        const unit = data.sections
          .flatMap((section) => section.units)
          .find((candidate) => candidate.id === issue.unitId);
        if (!unit) return;
        setTab("outline");
        if (unit.content.type === "QUIZ") {
          setEditingQuiz({ id: unit.content.quizId, title: unit.title });
        } else {
          setEditingUnit(unit);
        }
        return;
      }
    }
  }
  const problemUnitIds = new Set<string>(
    (check.data?.issues ?? []).flatMap((issue) =>
      issue.unitId === null ? [] : [issue.unitId as string],
    ),
  );

  return (
    <>
      <PageHeader
        title={data.title}
        description={data.summary}
        above={
          <Button variant="ghost" size="sm" asChild className="-ml-3">
            <Link href="/admin/courses">
              <ArrowLeft weight={ICON_WEIGHT} />
              All courses
            </Link>
          </Button>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={STATUS_TONE[data.status]}>{STATUS_LABEL[data.status]}</Badge>

            <Button variant="ghost" size="sm" asChild>
              <a href={`/courses/${data.slug}`} target="_blank" rel="noopener noreferrer">
                Preview
                <ArrowSquareOut weight={ICON_WEIGHT} aria-hidden />
              </a>
            </Button>

            {data.status === "PUBLISHED" ? (
              <Button
                variant="outline"
                disabled={archiveCourse.isPending}
                onClick={() => {
                  archiveCourse.mutate();
                }}
              >
                {archiveCourse.isPending ? "Archiving…" : "Archive"}
              </Button>
            ) : (
              <Button
                disabled={!canPublish || publishCourse.isPending}
                onClick={() => {
                  publishCourse.mutate();
                }}
              >
                {publishCourse.isPending ? "Publishing…" : "Publish"}
              </Button>
            )}
          </div>
        }
        below={
          <SegmentedControl
            label="What to edit"
            options={[
              { value: "outline", label: "Outline" },
              { value: "settings", label: "Settings" },
            ]}
            value={tab}
            onValueChange={setTab}
          />
        }
      />

      {publishCourse.error ? (
        <p role="alert" className="pb-4 text-sm text-destructive">
          {publishCourse.error.message}
        </p>
      ) : null}

      {/*
        The work on the left, and what stands between it and learners on the
        right — the checklist and the course at a glance, kept in view while
        the outline scrolls. One column below xl, checklist first.
      */}
      <div className="grid items-start gap-6 pt-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <aside className="space-y-4 xl:sticky xl:top-20 xl:order-last">
          <PublishPanel courseId={courseId} onFix={goToFix} />
          <CourseAtAGlance
            course={data}
            onOpenSettings={
              tab === "settings"
                ? null
                : () => {
                    setTab("settings");
                  }
            }
          />
        </aside>

        <div className="min-w-0">
          {tab === "outline" ? (
            <BuilderOutline
              course={data}
              problemUnitIds={problemUnitIds}
              onEditUnit={setEditingUnit}
              onEditQuiz={(quizId, unitTitle) => {
                setEditingQuiz({ id: quizId, title: unitTitle });
              }}
            />
          ) : (
            <CourseSettings
              course={data}
              categories={categories.data ?? [data.category]}
            />
          )}
        </div>
      </div>

      {/* Keyed on the unit, so opening a different lesson starts a fresh draft
          rather than carrying the last one's edits across. */}
      {editingUnit ? (
        <UnitEditor
          key={editingUnit.id}
          unit={editingUnit}
          courseId={courseId}
          courseSlug={data.slug}
          onClose={() => {
            setEditingUnit(null);
          }}
        />
      ) : null}

      {editingQuiz ? (
        <QuizEditor
          key={editingQuiz.id}
          quizId={editingQuiz.id}
          courseId={courseId}
          unitTitle={editingQuiz.title}
          onClose={() => {
            setEditingQuiz(null);
          }}
        />
      ) : null}
    </>
  );
}
