"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  ArrowSquareOut,
  CaretDown,
  CaretUp,
  CheckCircle,
  DotsThree,
  GearSix,
  House,
  Info,
  Trash,
  Warning,
} from "@phosphor-icons/react/dist/ssr";
import {
  useAdminCourse,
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
import { ConfirmDialog } from "@corelearn/ui/components/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@corelearn/ui/components/dropdown-menu";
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
import { BuilderAddMenu, BuilderOutline } from "@/features/admin/builder/builder-outline";
import {
  OVERVIEW,
  allUnits,
  defaultView,
  queryFromSelection,
  sameSelection,
  selectionFromQuery,
  type BuilderSelection,
  type UnitView,
} from "@/features/admin/builder/builder-selection";
import { CourseSettings } from "@/features/admin/builder/course-settings";
import {
  CourseActionDialog,
  useCourseActionRights,
  type CourseAction,
} from "@/features/admin/course-actions";
import { useAreaHref } from "@/lib/area";
import { QuizEditor } from "@/features/admin/builder/quiz-editor";
import { SurveyResults } from "@/features/admin/builder/survey-results";
import { UNIT_LABELS } from "@/features/admin/builder/unit-icons";
import { UnitEditor, type EditorHandle } from "@/features/admin/builder/unit-editor";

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
    <div className="grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]" aria-busy>
      <Skeleton className="h-96 w-full rounded-card" />
      <div className="space-y-4">
        <Skeleton className="h-9 w-1/2" />
        <Skeleton className="h-5 w-1/3" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    </div>
  );
}

/** The course in six lines, so nobody has to open Settings to check one. */
function CourseAtAGlance({
  course,
  onOpenSettings,
}: {
  course: CourseDetail;
  onOpenSettings: () => void;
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
      // Left out below lg, as 202 had it: above the outline there, it pushes
      // the lessons a screen down, and Settings says the same things.
      className="hidden rounded-card border border-border bg-card p-4 lg:block"
    >
      <div className="flex items-center justify-between gap-2 pb-2">
        <h2 id="at-a-glance" className="font-medium">
          This course
        </h2>
        <Button variant="ghost" size="sm" className="-mr-2" onClick={onOpenSettings}>
          Edit settings
        </Button>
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

/** What each kind of issue's button says; where it goes is the builder's to decide. */
const FIX_LABELS: Record<PublishIssue["code"], string> = {
  NO_SUMMARY: "Write it",
  NO_COVER_IMAGE: "Add one",
  EMPTY_SECTION: "Show me",
  EMPTY_UNIT: "Open the lesson",
  QUIZ_WITHOUT_CORRECT_ANSWER: "Open the quiz",
};

/**
 * The pre-publish checklist.
 *
 * Blocking items first, because a warning read before a blocker wastes the
 * reader's attention on the thing that was not stopping them. Each item says
 * what is wrong in the author's own terms rather than naming a rule.
 */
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

/** One entry in the outline's short list above the lessons: Overview, Settings. */
function PaneLink({
  icon: Icon,
  label,
  current,
  note,
  onSelect,
}: {
  icon: typeof House;
  label: string;
  current: boolean;
  note?: string | undefined;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      aria-current={current ? "true" : undefined}
      onClick={onSelect}
      className={cn(
        "flex h-9 w-full items-center gap-2.5 rounded-control px-2 text-sm font-medium transition-colors duration-150 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
        current
          ? "bg-primary-soft text-primary-soft-foreground"
          : "text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      <Icon size={18} weight={current ? "fill" : ICON_WEIGHT} aria-hidden />
      {label}
      {note ? (
        <span className="ml-auto text-xs font-normal text-warning-foreground">
          {note}
        </span>
      ) : null}
    </button>
  );
}

/** Where a lesson sits, and the way to the ones either side of it. */
function LessonHeader({
  course,
  unit,
  view,
  onSelect,
}: {
  course: CourseDetail;
  unit: Unit;
  view: UnitView;
  onSelect: (selection: BuilderSelection) => void;
}) {
  const units = allUnits(course);
  const index = units.findIndex((candidate) => candidate.id === unit.id);
  const previous = index > 0 ? units[index - 1] : undefined;
  const next = units[index + 1];
  const section = course.sections.find((candidate) => candidate.id === unit.sectionId);
  const inSection =
    section?.units.findIndex((candidate) => candidate.id === unit.id) ?? 0;

  function open(target: Unit) {
    onSelect({ kind: "unit", unitId: target.id, view: defaultView(target) });
  }

  return (
    <header className="space-y-4 border-b border-border pb-5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
          {section ? `${section.title} · ` : ""}lesson {inSection + 1} of{" "}
          {section?.units.length ?? 1}
        </p>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={
            previous ? `Previous lesson: ${previous.title}` : "No previous lesson"
          }
          disabled={!previous}
          onClick={() => {
            if (previous) open(previous);
          }}
        >
          <CaretUp weight={ICON_WEIGHT} />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={next ? `Next lesson: ${next.title}` : "No next lesson"}
          disabled={!next}
          onClick={() => {
            if (next) open(next);
          }}
        >
          <CaretDown weight={ICON_WEIGHT} />
        </Button>
        <Button variant="ghost" size="sm" asChild>
          <a
            href={`/learn/${course.slug}/${unit.id}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Preview
            <ArrowSquareOut weight={ICON_WEIGHT} aria-hidden />
          </a>
        </Button>
      </div>

      <div>
        <h1 className="font-display text-3xl text-balance">{unit.title}</h1>
        <p className="pt-1 text-sm text-muted-foreground">
          {UNIT_LABELS[unit.type]} · {formatDuration(unit.estimatedMinutes)}
        </p>
      </div>

      {unit.content.type === "QUIZ" ? (
        <SegmentedControl
          label="What to edit"
          options={[
            { value: "questions", label: "Questions" },
            { value: "details", label: "Details" },
          ]}
          value={view}
          onValueChange={(nextView) => {
            onSelect({ kind: "unit", unitId: unit.id, view: nextView });
          }}
        />
      ) : null}

      {unit.content.type === "SURVEY" ? (
        <SegmentedControl
          label="What to see"
          options={[
            { value: "details", label: "Questions" },
            { value: "results", label: "Results" },
          ]}
          value={view}
          onValueChange={(nextView) => {
            onSelect({ kind: "unit", unitId: unit.id, view: nextView });
          }}
        />
      ) : null}
    </header>
  );
}

/**
 * The course builder.
 *
 * Two panes, the way an author works (decision 211): the outline pinned on
 * the left, always in view, and on the right whatever is open — the course's
 * overview and publish checklist, its settings, or one lesson with the page's
 * width to be written in. Opening the next lesson is one click in the outline
 * rather than closing a drawer and opening another.
 *
 * What is open is kept in the address (`?lesson=…`, `?view=settings`), with
 * `replaceState`, so a refresh or a shared link opens the same lesson and Back
 * still leaves the builder rather than stepping through every lesson visited.
 *
 * Whichever editor is open reports when it has unsaved changes. Opening
 * something else while it does asks first — save them, keep editing, or throw
 * them away — in a dialog, since the click that asked was in the outline.
 */
export function CourseBuilder({
  courseId,
  initialQuery,
}: {
  courseId: string;
  initialQuery: { lesson?: string; view?: string };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const href = useAreaHref();
  const rights = useCourseActionRights();
  // Archive and delete both ask first, in the same dialog as the courses list.
  const [courseAction, setCourseAction] = useState<CourseAction | null>(null);
  const course = useAdminCourse(courseId);
  const check = usePublishCheck(courseId);
  const categories = useAllCourseCategories();
  const publishCourse = usePublishCourse(courseId);

  // Null until something is picked, so the address's choice can wait for the
  // course to load before it is resolved against the lessons.
  const [chosen, setChosen] = useState<BuilderSelection | null>(null);
  const editor = useRef<EditorHandle>(null);
  const [dirty, setDirty] = useState(false);
  const [pending, setPending] = useState<BuilderSelection | null>(null);
  const [savingFirst, setSavingFirst] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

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
  const units = allUnits(data);
  const canPublish = check.data?.canPublish ?? false;
  const blockingCount = (check.data?.issues ?? []).filter(
    (issue) => issue.blocking,
  ).length;

  // A lesson deleted from under the selection falls back to the overview.
  const asked = chosen ?? selectionFromQuery(initialQuery, data);
  const openUnit =
    asked.kind === "unit" ? units.find((unit) => unit.id === asked.unitId) : undefined;
  const selection: BuilderSelection =
    asked.kind === "unit" && !openUnit ? OVERVIEW : asked;

  /** Opens something, without asking. */
  function go(next: BuilderSelection) {
    setChosen(next);
    window.history.replaceState(null, "", `${pathname}${queryFromSelection(next, data)}`);
    window.scrollTo({ top: 0 });
  }

  /** Opens something, asking first if the open editor has unsaved changes. */
  function select(next: BuilderSelection) {
    if (sameSelection(next, selection)) return;
    if (dirty) {
      setSaveError(null);
      setPending(next);
      return;
    }
    go(next);
  }

  function selectUnit(unit: Unit, view?: UnitView) {
    select({ kind: "unit", unitId: unit.id, view: view ?? defaultView(unit) });
  }

  async function saveThenGo() {
    if (!pending) return;
    setSavingFirst(true);
    setSaveError(null);
    try {
      await editor.current?.save();
      const next = pending;
      setPending(null);
      go(next);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "That did not save.");
    } finally {
      setSavingFirst(false);
    }
  }

  /**
   * Opens something and brings one thing in it into view. It is rendered
   * before the element is looked for, so it is there to find.
   */
  function reveal(next: BuilderSelection, elementId: string) {
    flushSync(() => {
      go(next);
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
        reveal({ kind: "settings" }, "course-summary");
        return;
      case "NO_COVER_IMAGE":
        reveal({ kind: "settings" }, "course-cover-field");
        return;
      case "EMPTY_SECTION":
        reveal(
          selection,
          issue.sectionId ? `section-${issue.sectionId}` : "add-first-section",
        );
        return;
      case "EMPTY_UNIT":
      case "QUIZ_WITHOUT_CORRECT_ANSWER": {
        const unit = units.find((candidate) => candidate.id === issue.unitId);
        if (!unit) return;
        selectUnit(
          unit,
          issue.code === "QUIZ_WITHOUT_CORRECT_ANSWER" ? "questions" : "details",
        );
        return;
      }
    }
  }

  /** After a delete: the next lesson, else the one before, else the overview. */
  function afterDeleting(unitId: string) {
    const index = units.findIndex((unit) => unit.id === unitId);
    const neighbour = units[index + 1] ?? units[index - 1];
    go(
      neighbour
        ? { kind: "unit", unitId: neighbour.id, view: defaultView(neighbour) }
        : OVERVIEW,
    );
  }

  const problemUnitIds = new Set<string>(
    (check.data?.issues ?? []).flatMap((issue) =>
      issue.unitId === null ? [] : [issue.unitId as string],
    ),
  );

  return (
    <>
      {/*
        One column below lg: the outline on its own, and whatever is opened
        from it in its place, with a way back. The overview is the exception —
        its checklist sits above the outline, as it did before.
      */}
      <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)]">
        <aside
          aria-label="Course outline and pages"
          className={cn(
            "order-last flex-col rounded-card border border-border bg-card lg:sticky lg:top-[5.5rem] lg:order-first lg:flex lg:max-h-[calc(100dvh-7rem)]",
            selection.kind === "overview" ? "flex" : "hidden",
          )}
        >
          <div className="space-y-3 border-b border-border p-3">
            <Button variant="ghost" size="sm" asChild className="-ml-1 h-8 px-2">
              <Link href={href("/courses")}>
                <ArrowLeft weight={ICON_WEIGHT} />
                All courses
              </Link>
            </Button>

            <div className="px-1">
              <p className="line-clamp-2 font-display text-lg leading-snug text-balance">
                {data.title}
              </p>
              <Badge variant={STATUS_TONE[data.status]} className="mt-1.5">
                {STATUS_LABEL[data.status]}
              </Badge>
            </div>

            <div className="flex items-center gap-2">
              <BuilderAddMenu
                course={data}
                activeSectionId={openUnit?.sectionId ?? null}
                onAdded={(unit) => {
                  selectUnit(unit);
                }}
              />
              <div className="ml-auto flex items-center gap-1">
                {rights.delete || (rights.archive && data.status === "PUBLISHED") ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`More for ${data.title}`}
                      >
                        <DotsThree weight="bold" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {rights.archive && data.status === "PUBLISHED" ? (
                        <DropdownMenuItem
                          onSelect={() => {
                            setCourseAction("archive");
                          }}
                        >
                          <Archive weight={ICON_WEIGHT} aria-hidden />
                          Archive course
                        </DropdownMenuItem>
                      ) : null}
                      {rights.delete ? (
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => {
                            setCourseAction("delete");
                          }}
                        >
                          <Trash weight={ICON_WEIGHT} aria-hidden />
                          Delete course
                        </DropdownMenuItem>
                      ) : null}
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
                {/*
                  Nothing in Publish's place once published. Archive used to
                  take it, so the second click of a double-click archived the
                  course the first had just published; it is in the "…" menu
                  now, behind a question. DECISIONS 239.
                */}
                {data.status === "PUBLISHED" ? null : (
                  // Publishing an archived course is what restores it, through
                  // the same checklist.
                  <Button
                    size="sm"
                    disabled={!canPublish || publishCourse.isPending}
                    onClick={() => {
                      publishCourse.mutate();
                    }}
                  >
                    {data.status === "ARCHIVED"
                      ? publishCourse.isPending
                        ? "Restoring…"
                        : "Restore"
                      : publishCourse.isPending
                        ? "Publishing…"
                        : "Publish"}
                  </Button>
                )}
              </div>
            </div>
            {publishCourse.error ? (
              <p role="alert" className="text-sm text-destructive">
                {publishCourse.error.message}
              </p>
            ) : null}
          </div>

          <nav
            aria-label="Course pages"
            className="space-y-0.5 border-b border-border p-2"
          >
            <PaneLink
              icon={House}
              label="Overview"
              current={selection.kind === "overview"}
              note={blockingCount > 0 ? `${String(blockingCount)} to fix` : undefined}
              onSelect={() => {
                select(OVERVIEW);
              }}
            />
            <PaneLink
              icon={GearSix}
              label="Settings"
              current={selection.kind === "settings"}
              onSelect={() => {
                select({ kind: "settings" });
              }}
            />
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            <BuilderOutline
              course={data}
              selectedUnitId={openUnit?.id ?? null}
              problemUnitIds={problemUnitIds}
              onSelectUnit={selectUnit}
            />
          </div>
        </aside>

        <div className="min-w-0">
          {selection.kind !== "overview" ? (
            <Button
              variant="ghost"
              size="sm"
              className="mb-3 -ml-3 lg:hidden"
              onClick={() => {
                select(OVERVIEW);
              }}
            >
              <ArrowLeft weight={ICON_WEIGHT} />
              Outline
            </Button>
          ) : null}

          {selection.kind === "overview" ? (
            <div className="space-y-6">
              <PageHeader
                title={data.title}
                description={data.summary}
                actions={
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
                }
              />
              <div className="grid items-start gap-4 xl:grid-cols-2">
                <PublishPanel courseId={courseId} onFix={goToFix} />
                <CourseAtAGlance
                  course={data}
                  onOpenSettings={() => {
                    select({ kind: "settings" });
                  }}
                />
              </div>
            </div>
          ) : null}

          {selection.kind === "settings" ? (
            <div className="space-y-6">
              <PageHeader
                title="Settings"
                description="What the course is, who can take it, and what finishing it means."
              />
              <CourseSettings
                course={data}
                categories={categories.data ?? [data.category]}
                handle={editor}
                onDirtyChange={setDirty}
              />
            </div>
          ) : null}

          {selection.kind === "unit" && openUnit ? (
            <div className="space-y-6">
              <LessonHeader
                course={data}
                unit={openUnit}
                view={selection.view}
                onSelect={select}
              />
              {/* Keyed on the lesson and the view, so each opens from its
                  own saved copy rather than the last one's draft. */}
              {openUnit.content.type === "SURVEY" && selection.view === "results" ? (
                <SurveyResults key={`${openUnit.id}-results`} unitId={openUnit.id} />
              ) : openUnit.content.type === "QUIZ" && selection.view === "questions" ? (
                <QuizEditor
                  key={`${openUnit.id}-questions`}
                  quizId={openUnit.content.quizId}
                  courseId={courseId}
                  handle={editor}
                  onDirtyChange={setDirty}
                />
              ) : (
                <UnitEditor
                  key={`${openUnit.id}-details`}
                  unit={openUnit}
                  courseId={courseId}
                  handle={editor}
                  onDirtyChange={setDirty}
                  onDeleted={() => {
                    afterDeleting(openUnit.id);
                  }}
                />
              )}
            </div>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={pending !== null}
        title="Save your changes first?"
        body={
          selection.kind === "settings"
            ? "The course settings have changes you have not saved."
            : `“${openUnit?.title ?? "This lesson"}” has changes you have not saved.`
        }
        tone="default"
        confirmLabel="Save them"
        pendingLabel="Saving…"
        cancelLabel="Keep editing"
        pending={savingFirst}
        error={saveError}
        alternative={{
          label: "Throw them away",
          onSelect: () => {
            const next = pending;
            setPending(null);
            if (next) go(next);
          },
        }}
        onConfirm={() => {
          void saveThenGo();
        }}
        onCancel={() => {
          setPending(null);
        }}
      />

      <CourseActionDialog
        course={courseAction === null ? null : data}
        action={courseAction}
        onClose={() => {
          setCourseAction(null);
        }}
        onDeleted={() => {
          router.replace(href("/courses"));
        }}
      />
    </>
  );
}
