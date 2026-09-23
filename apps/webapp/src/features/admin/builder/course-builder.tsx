"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ArrowLeft,
  ArrowSquareOut,
  CheckCircle,
  Info,
  Warning,
} from "@phosphor-icons/react/dist/ssr";
import {
  useAdminCourse,
  useArchiveCourse,
  useCourseCategories,
  usePublishCheck,
  usePublishCourse,
} from "@corelearn/api-client";
import type { CourseStatus, Unit } from "@corelearn/contracts";

import { Badge } from "@corelearn/ui/components/badge";
import { Button } from "@corelearn/ui/components/button";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { SegmentedControl } from "@corelearn/ui/components/segmented-control";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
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

/**
 * The pre-publish checklist.
 *
 * Blocking items first, because a warning read before a blocker wastes the
 * reader's attention on the thing that was not stopping them. Each item says
 * what is wrong in the author's own terms rather than naming a rule.
 */
function PublishPanel({ courseId }: { courseId: string }) {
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
        canPublish ? "border-border bg-card" : "border-warning-foreground/30 bg-warning-soft",
      )}
    >
      <p className="pb-3 font-medium">
        {canPublish
          ? `${String(warnings.length)} thing${warnings.length === 1 ? "" : "s"} worth fixing`
          : `${String(blocking.length)} thing${blocking.length === 1 ? "" : "s"} to fix before publishing`}
      </p>

      <ul className="space-y-2">
        {[...blocking, ...warnings].map((issue) => (
          <li key={`${issue.code}-${issue.unitId ?? "course"}`} className="flex gap-3">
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
            <p className="text-sm text-pretty">
              {issue.message}
              {!issue.blocking ? (
                <span className="text-muted-foreground">{" Not blocking."}</span>
              ) : null}
            </p>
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
  const categories = useCourseCategories();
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
              <a
                href={`/courses/${data.slug}`}
                target="_blank"
                rel="noopener noreferrer"
              >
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

      <div className="max-w-3xl pb-6">
        <PublishPanel courseId={courseId} />
      </div>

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
        <CourseSettings course={data} categories={categories.data ?? [data.category]} />
      )}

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
