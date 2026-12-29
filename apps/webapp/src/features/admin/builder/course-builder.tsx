"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  Archive,
  ArrowLeft,
  ArrowSquareOut,
  CaretDown,
  CaretUp,
  DotsThree,
  GearSix,
  House,
  ListDashes,
  Trash,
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
import { formatDuration, formatQuantity } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import { HomeError } from "@/features/home/home-error";
import { BuilderAddMenu, BuilderOutline } from "@/features/admin/builder/builder-outline";
import {
  HOME,
  allUnits,
  defaultView,
  queryFromSelection,
  sameSelection,
  selectionFromQuery,
  type BuilderSelection,
  type UnitView,
} from "@/features/admin/builder/builder-selection";
import { CourseHome } from "@/features/admin/builder/course-home";
import { CourseSettings } from "@/features/admin/builder/course-settings";
import { OutlinePlanner } from "@/features/admin/builder/outline-planner";
import { editorPartsOf, isUnstartedPage } from "@/features/admin/builder/part-blocks";
import {
  CourseActionDialog,
  useCourseActionRights,
  type CourseAction,
} from "@/features/admin/course-actions";
import { useAreaHref } from "@/lib/area";
import { toInternalHref } from "@/lib/navigation";
import { useLeavingByLink } from "@/lib/use-unsaved-changes";
import { QuizEditor } from "@/features/admin/builder/quiz-editor";
import { SurveyResults } from "@/features/admin/builder/survey-results";
import { lessonKind, type AddKind } from "@/features/admin/builder/unit-icons";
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

/** One entry in the short list above the lessons: Course home, Outline, Settings. */
function PaneLink({
  icon: Icon,
  label,
  current,
  note,
  quiet = false,
  onSelect,
}: {
  icon: typeof House;
  label: string;
  current: boolean;
  note?: string | undefined;
  /** A note that only says what the page is for, not that something is wrong. */
  quiet?: boolean;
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
        <span
          className={cn(
            "ml-auto text-xs font-normal",
            quiet ? "text-muted-foreground" : "text-warning-foreground",
          )}
        >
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
  const sectionIndex = course.sections.findIndex(
    (candidate) => candidate.id === unit.sectionId,
  );
  const section = course.sections[sectionIndex];
  const inSection =
    section?.units.findIndex((candidate) => candidate.id === unit.id) ?? 0;
  // A lesson is made of parts (DECISIONS 273); the header says how many, so
  // the strip below is not the first place the author learns it.
  const parts =
    unit.content.type !== "PAGE"
      ? null
      : isUnstartedPage(unit.content)
        ? "No parts yet"
        : formatQuantity(editorPartsOf(unit.content.blocks).length, "part");

  function open(target: Unit) {
    onSelect({ kind: "unit", unitId: target.id, view: defaultView(target) });
  }

  return (
    <header className="space-y-4 border-b border-border pb-5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
          {section ? `Module ${String(sectionIndex + 1)} · ${section.title} · ` : ""}
          lesson {inSection + 1} of {section?.units.length ?? 1}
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
          {[lessonKind(unit.type), parts, formatDuration(unit.estimatedMinutes)]
            .filter((part) => part !== null)
            .join(" · ")}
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
 * the left, always in view, and on the right whatever is open — the course
 * home with its publish checklist, the outline planner, its settings, or one
 * lesson with the page's width to be written in (DECISIONS 276). Opening the next lesson is one click in the outline
 * rather than closing a drawer and opening another.
 *
 * What is open is kept in the address (`?lesson=…`, `?view=outline`), with
 * `replaceState`, so a refresh or a shared link opens the same lesson and Back
 * still leaves the builder rather than stepping through every lesson visited.
 *
 * Whichever editor is open reports when it has unsaved changes. Opening
 * something else while it does asks first — save them, keep editing, or throw
 * them away — in a dialog, since the click that asked was in the outline. A
 * link out of the editor, from the app's menu or anywhere else, asks the same.
 */
export function CourseBuilder({
  courseId,
  initialQuery,
}: {
  courseId: string;
  initialQuery: { lesson?: string; view?: string; block?: string };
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
  // The same, for an answer that arrives later: a lesson is added over a
  // request, and what was typed meanwhile is not in the render that asked.
  const dirtyNow = useRef(false);
  const reportDirty = useCallback((next: boolean) => {
    dirtyNow.current = next;
    setDirty(next);
  }, []);
  // What was asked for while there were changes to save: something else in this
  // course, or the address of another page.
  const [pending, setPending] = useState<BuilderSelection | string | null>(null);
  const [savingFirst, setSavingFirst] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // The lesson just added as a Reading: it opens in its editor rather than
  // asking how to start, because that has been answered. DECISIONS 304.
  const [writing, setWriting] = useState<string | null>(null);

  const askBeforeLeaving = useCallback((address: string) => {
    setSaveError(null);
    setPending(address);
  }, []);
  useLeavingByLink(dirty, askBeforeLeaving);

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

  // A lesson deleted from under the selection falls back to the course home.
  const asked = chosen ?? selectionFromQuery(initialQuery, data);
  const openUnit =
    asked.kind === "unit" ? units.find((unit) => unit.id === asked.unitId) : undefined;
  const selection: BuilderSelection = asked.kind === "unit" && !openUnit ? HOME : asked;

  /** Opens something, without asking. */
  function go(next: BuilderSelection) {
    setChosen(next);
    window.history.replaceState(null, "", `${pathname}${queryFromSelection(next, data)}`);
    window.scrollTo({ top: 0 });
  }

  /** Carries on to what was asked for, once the changes are dealt with. */
  function proceed(next: BuilderSelection | string) {
    setPending(null);
    if (typeof next === "string") router.push(toInternalHref(next));
    else go(next);
  }

  /** Opens something, asking first if the open editor has unsaved changes. */
  function select(next: BuilderSelection) {
    if (sameSelection(next, selection)) return;
    if (dirtyNow.current) {
      setSaveError(null);
      setPending(next);
      return;
    }
    go(next);
  }

  function selectUnit(unit: Unit, view?: UnitView) {
    select({ kind: "unit", unitId: unit.id, view: view ?? defaultView(unit) });
  }

  /** Opens a lesson Add has just made, as the kind that was picked. */
  function openAdded(unit: Unit, kind: AddKind) {
    setWriting(kind.write ? unit.id : null);
    selectUnit(unit);
  }

  const planOutline =
    selection.kind === "outline"
      ? null
      : () => {
          select({ kind: "outline" });
        };

  async function saveThenGo() {
    if (pending === null) return;
    setSavingFirst(true);
    setSaveError(null);
    try {
      await editor.current?.save();
      proceed(pending);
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

  /** Where each checklist button goes: the field, the module, or the lesson. */
  function goToFix(issue: PublishIssue) {
    switch (issue.code) {
      // Both on the course home, where the checklist is: no page change.
      case "NO_SUMMARY":
        reveal(HOME, "course-summary");
        return;
      case "NO_COVER_IMAGE":
        reveal(HOME, "course-cover-field");
        return;
      case "EMPTY_SECTION":
        // A course with no modules at all is planned, not hunted for.
        if (!issue.sectionId) {
          select({ kind: "outline" });
          return;
        }
        reveal(selection, `section-${issue.sectionId}`);
        return;
      case "EMPTY_UNIT":
      case "QUIZ_WITHOUT_CORRECT_ANSWER": {
        const unit = units.find((candidate) => candidate.id === issue.unitId);
        if (!unit) return;
        // Straight to the block still to fill in, when there is one.
        if (issue.blockId) {
          select({
            kind: "unit",
            unitId: unit.id,
            view: "details",
            block: issue.blockId,
          });
          return;
        }
        selectUnit(
          unit,
          issue.code === "QUIZ_WITHOUT_CORRECT_ANSWER" ? "questions" : "details",
        );
        return;
      }
    }
  }

  /** After a delete: the next lesson, else the one before, else the course home. */
  function afterDeleting(unitId: string) {
    const index = units.findIndex((unit) => unit.id === unitId);
    const neighbour = units[index + 1] ?? units[index - 1];
    go(
      neighbour
        ? { kind: "unit", unitId: neighbour.id, view: defaultView(neighbour) }
        : HOME,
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
        from it in its place, with a way back. The course home is the
        exception — the outline sits under it, as it did under the overview.
      */}
      <div className="grid items-start gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] xl:grid-cols-[19rem_minmax(0,1fr)]">
        <aside
          aria-label="Course outline and pages"
          className={cn(
            "order-last flex-col rounded-card border border-border bg-card lg:sticky lg:top-[5.5rem] lg:order-first lg:flex lg:max-h-[calc(100dvh-7rem-1px)]",
            selection.kind === "home" ? "flex" : "hidden",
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
                onAdded={openAdded}
                onPlanOutline={planOutline}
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
              label="Course home"
              current={selection.kind === "home"}
              note={blockingCount > 0 ? `${String(blockingCount)} to fix` : undefined}
              onSelect={() => {
                select(HOME);
              }}
            />
            <PaneLink
              icon={ListDashes}
              label="Outline"
              current={selection.kind === "outline"}
              note="plan it in one list"
              quiet
              onSelect={() => {
                select({ kind: "outline" });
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

          {/* relative, or the outline's screen-reader text is placed outside
              this scroller and makes the whole page longer than it is. */}
          <div className="relative min-h-0 flex-1 overflow-y-auto p-2">
            <BuilderOutline
              course={data}
              selectedUnitId={openUnit?.id ?? null}
              problemUnitIds={problemUnitIds}
              onSelectUnit={selectUnit}
              onAdded={openAdded}
              onPlanOutline={planOutline}
            />
          </div>
        </aside>

        {/*
          A page lesson fills the window down to its bottom edge, past the
          shell's own padding, so its bar of blocks is docked there however
          short the lesson is. What is taken off is the shell's header, its line
          and that padding. DECISIONS 311.
        */}
        <div
          className={cn(
            "min-w-0",
            selection.kind === "unit" &&
              openUnit?.content.type === "PAGE" &&
              "-mb-6 flex min-h-[calc(100dvh-5.5rem-1px)] flex-col items-stretch",
          )}
        >
          {selection.kind !== "home" ? (
            <Button
              variant="ghost"
              size="sm"
              className="mb-3 -ml-3 self-start lg:hidden"
              onClick={() => {
                select(HOME);
              }}
            >
              <ArrowLeft weight={ICON_WEIGHT} />
              Course home
            </Button>
          ) : null}

          {selection.kind === "home" ? (
            // The form stops at 64rem, a comfortable line to read and write. The
            // limit is on the whole page, 64 + 1.5 of gap + 19 of checklist, so
            // the header still ends where the checklist does. DECISIONS 317.
            <div className="max-w-[84.5rem] space-y-6">
              <PageHeader
                title="Course home"
                description="The page learners see before they start. Change anything on it right here."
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
              <CourseHome
                course={data}
                categories={categories.data ?? [data.category]}
                handle={editor}
                onDirtyChange={reportDirty}
                onFix={goToFix}
                onPlanOutline={() => {
                  select({ kind: "outline" });
                }}
              />
            </div>
          ) : null}

          {selection.kind === "outline" ? (
            <OutlinePlanner
              course={data}
              handle={editor}
              onDirtyChange={reportDirty}
              onDone={(built, firstNewUnitId) => {
                // Looked up in the course as built: this render's copy has
                // not got it yet.
                const first = allUnits(built).find((unit) => unit.id === firstNewUnitId);
                go(
                  first
                    ? { kind: "unit", unitId: first.id, view: defaultView(first) }
                    : HOME,
                );
              }}
              onSkip={() => {
                go(HOME);
              }}
            />
          ) : null}

          {selection.kind === "settings" ? (
            <div className="space-y-6">
              <PageHeader
                title="Settings"
                description="Who can take it, what finishing it means, and who teaches it."
              />
              <CourseSettings course={data} handle={editor} onDirtyChange={reportDirty} />
            </div>
          ) : null}

          {selection.kind === "unit" && openUnit ? (
            <div className="flex flex-1 flex-col gap-6">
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
                  onDirtyChange={reportDirty}
                />
              ) : (
                <UnitEditor
                  key={`${openUnit.id}-details`}
                  unit={openUnit}
                  courseId={courseId}
                  arriveAt={selection.kind === "unit" ? selection.block : undefined}
                  startWriting={writing === openUnit.id}
                  handle={editor}
                  onDirtyChange={reportDirty}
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
            : selection.kind === "home"
              ? "The course home has changes you have not saved."
              : selection.kind === "outline"
                ? "The outline has changes you have not built yet."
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
            if (pending !== null) proceed(pending);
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
