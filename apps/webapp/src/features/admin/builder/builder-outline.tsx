"use client";

import { useRef, useState, type ReactNode } from "react";
import {
  ArrowsDownUp,
  DotsThree,
  FileText,
  ListDashes,
  ListNumbers,
  PencilSimple,
  Plus,
  PuzzlePiece,
  Question,
  SquaresFour,
  Trash,
} from "@phosphor-icons/react/dist/ssr";
import {
  useCreateSection,
  useCreateUnit,
  useRemoveSection,
  useRenameSection,
  useReorderSections,
  useReorderUnits,
} from "@corelearn/api-client";
import { toId, type CourseDetail, type Unit } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuPortal,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@corelearn/ui/components/dropdown-menu";
import { ICON_WEIGHT, type PhosphorIcon } from "@corelearn/ui/lib/icon";
import {
  InlineEditableText,
  type InlineEditableTextHandle,
} from "@corelearn/ui/components/inline-editable-text";
import { SortableGroups } from "@corelearn/ui/components/sortable-groups";
import { ConfirmDialog } from "@corelearn/ui/components/confirm-dialog";
import { formatUnitCount } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import { allUnits, type UnitView } from "@/features/admin/builder/builder-selection";
import { latestFailure } from "@/features/admin/builder/latest-failure";
import { isUnstartedPage } from "@/features/admin/builder/part-blocks";
import {
  ADD_ACTIVITIES,
  ADD_CONTENT,
  ADD_LESSON,
  UNIT_ICONS,
  UNIT_LABELS,
  type AddKind,
} from "@/features/admin/builder/unit-icons";

/** Told about a lesson Add has just made, and the kind that was picked for it. */
export type OnAdded = (unit: Unit, kind: AddKind) => void;

/**
 * Adding a lesson, and handing back the one that was added.
 *
 * The mutation answers with the whole course (decision 059), so the new
 * lesson is whichever id was not there before. The builder opens it, the way
 * picking a kind and then hunting the outline for "New lesson" never did.
 *
 * The promise from `mutateAsync`, not `mutate`'s onSuccess: "Add to this
 * module" sits under an empty module, so the lesson it adds can make the
 * button itself go away — and `mutate`'s callbacks are dropped once the
 * component that called it has unmounted. The new lesson then stayed shut.
 */
function useAddUnit(course: CourseDetail, onAdded: OnAdded) {
  const createUnit = useCreateUnit(course.id);

  function add(sectionId: string, kind: AddKind) {
    const before = new Set(allUnits(course).map((unit) => unit.id));
    createUnit
      .mutateAsync({ sectionId: toId(sectionId), title: kind.title, type: kind.type })
      .then((next) => {
        const added = allUnits(next).find((unit) => !before.has(unit.id));
        if (added) onAdded(added, kind);
      })
      // A failure stays on the mutation, as it did with `mutate`.
      .catch(() => undefined);
  }

  return {
    add,
    pending: createUnit.isPending,
    error: createUnit.error,
    submittedAt: createUnit.submittedAt,
  };
}

/** A name and a line under it: how every choice on the Add menus is written. */
function Choice({
  icon: Icon,
  label,
  line,
}: {
  icon: PhosphorIcon;
  label: string;
  line: string;
}) {
  return (
    <>
      <Icon weight={ICON_WEIGHT} aria-hidden className="mt-0.5" />
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{label}</span>
        <span className="text-xs text-pretty text-muted-foreground">{line}</span>
      </span>
    </>
  );
}

/** One group of the Add menu, opening beside it. */
function AddGroup({
  icon,
  label,
  line,
  children,
}: {
  icon: PhosphorIcon;
  label: string;
  line: string;
  children: ReactNode;
}) {
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className="items-start py-2">
        <Choice icon={icon} label={label} line={line} />
      </DropdownMenuSubTrigger>
      {/* In a portal: the menu it opens from scrolls, and would clip it. */}
      <DropdownMenuPortal>
        <DropdownMenuSubContent className="w-72" sideOffset={subMenuOffset()}>
          {children}
        </DropdownMenuSubContent>
      </DropdownMenuPortal>
    </DropdownMenuSub>
  );
}

/**
 * Two menus of 18rem fit beside each other on anything but a phone, where the
 * second would open off the edge of the screen. There it opens over the first
 * instead, leaving a strip of it in view. Read as the menu opens, which is
 * only ever in a browser.
 */
function subMenuOffset(): number {
  return window.innerWidth < 640 ? -264 : 0;
}

function AddKindItem({
  kind,
  onPick,
}: {
  kind: AddKind;
  onPick: (kind: AddKind) => void;
}) {
  return (
    <DropdownMenuItem
      className="items-start py-2"
      onSelect={() => {
        onPick(kind);
      }}
    >
      <Choice icon={kind.icon} label={kind.label} line={kind.line} />
    </DropdownMenuItem>
  );
}

/**
 * What both Add menus make, grouped. DECISIONS 304.
 *
 * A lesson first, which opens asking how to start it. Then the two groups:
 * "Standard content" is a lesson that starts as one thing — a video, a PDF —
 * and opens on it, and "Learning activities" are what learners do rather than
 * read. A lesson's kind used to be picked only once it was open (276), which
 * was a click more for the commonest lesson there is, a video.
 */
function AddKindItems({ onPick }: { onPick: (kind: AddKind) => void }) {
  return (
    <DropdownMenuGroup>
      <AddKindItem kind={ADD_LESSON} onPick={onPick} />
      <AddGroup
        icon={FileText}
        label="Standard content"
        line="A lesson that starts as one thing: reading, video, PDF, audio or embed."
      >
        {ADD_CONTENT.map((kind) => (
          <AddKindItem key={kind.label} kind={kind} onPick={onPick} />
        ))}
      </AddGroup>
      <AddGroup
        icon={PuzzlePiece}
        label="Learning activities"
        line="A quiz, an assignment or a survey."
      >
        {ADD_ACTIVITIES.map((kind) => (
          <AddKindItem key={kind.label} kind={kind} onPick={onPick} />
        ))}
      </AddGroup>
    </DropdownMenuGroup>
  );
}

/**
 * The one Add button at the top of the outline.
 *
 * A lesson goes into the module you are working in — the open lesson's — or
 * the last one when nothing is open, and the menu says which before you pick.
 * In a course with no modules yet, picking a lesson makes "Module 1" first,
 * rather than offering a choice that would fail.
 */
export function BuilderAddMenu({
  course,
  activeSectionId,
  onAdded,
  onPlanOutline,
}: {
  course: CourseDetail;
  /** The open lesson's module, if a lesson is open. */
  activeSectionId: string | null;
  onAdded: OnAdded;
  /** Opens the outline planner; null while it is the page that is open. */
  onPlanOutline: (() => void) | null;
}) {
  const createSection = useCreateSection(course.id);
  const addUnit = useAddUnit(course, onAdded);

  const target =
    course.sections.find((section) => section.id === activeSectionId) ??
    course.sections.at(-1);
  const pending = addUnit.pending || createSection.isPending;
  // A failed add used to leave nothing behind but a button that said "Add"
  // again (COR-29 F05). The step that ran last says why, under the button,
  // and a later add that worked clears it.
  const failure = latestFailure(addUnit, createSection);

  function addSection() {
    createSection.mutate(`Module ${String(course.sections.length + 1)}`);
  }

  function addLesson(kind: AddKind) {
    if (target) {
      addUnit.add(target.id, kind);
      return;
    }
    createSection.mutate("Module 1", {
      onSuccess: (next) => {
        const first = next.sections[0];
        if (first) addUnit.add(first.id, kind);
      },
    });
  }

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" disabled={pending} className="self-start">
            <Plus weight={ICON_WEIGHT} aria-hidden />
            {pending ? "Adding…" : "Add"}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          <DropdownMenuLabel className="text-pretty">
            {target ? `Adds to “${target.title}”` : "Adds to a new Module 1"}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <AddKindItems onPick={addLesson} />
          <AddGroup
            icon={SquaresFour}
            label="More"
            line={onPlanOutline ? "A new module, or the whole outline." : "A new module."}
          >
            <DropdownMenuItem className="items-start py-2" onSelect={addSection}>
              <Choice
                icon={ListDashes}
                label="Module"
                line="A new chapter, after the last one."
              />
            </DropdownMenuItem>
            {onPlanOutline ? (
              <DropdownMenuItem className="items-start py-2" onSelect={onPlanOutline}>
                <Choice
                  icon={ListNumbers}
                  label="Plan the outline"
                  line="Every module and lesson, typed in one list."
                />
              </DropdownMenuItem>
            ) : null}
          </AddGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      {failure ? (
        <p role="alert" className="text-sm text-pretty text-destructive">
          {failure.message}
        </p>
      ) : null}
    </div>
  );
}

/** "Add to this module", under a module that is empty or being worked in. */
function AddToSection({
  course,
  sectionId,
  onAdded,
}: {
  course: CourseDetail;
  sectionId: string;
  onAdded: OnAdded;
}) {
  const addUnit = useAddUnit(course, onAdded);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 w-full justify-start pl-8 font-normal text-muted-foreground"
            disabled={addUnit.pending}
          >
            <Plus weight={ICON_WEIGHT} aria-hidden />
            {addUnit.pending ? "Adding…" : "Add to this module"}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-72">
          <AddKindItems
            onPick={(kind) => {
              addUnit.add(sectionId, kind);
            }}
          />
        </DropdownMenuContent>
      </DropdownMenu>
      {addUnit.error ? (
        <p role="alert" className="pb-1 pl-8 text-sm text-pretty text-destructive">
          {addUnit.error.message}
        </p>
      ) : null}
    </>
  );
}

/**
 * The course outline, pinned beside whatever is being edited.
 *
 * One line per lesson so a whole course fits in view, and the lesson that is
 * open stays lit as you move between them. Drag moves lessons inside a
 * module and between modules, and moves whole modules. Everything a drag can
 * do is also in a menu, because dnd-kit's keyboard sensor cannot cross
 * containers and "use a mouse" is not an acceptable answer to that.
 *
 * A module is stored as a section; the builder calls it what learners see it
 * called. DECISIONS 276.
 */
export function BuilderOutline({
  course,
  selectedUnitId,
  problemUnitIds,
  onSelectUnit,
  onAdded,
  onPlanOutline,
}: {
  course: CourseDetail;
  selectedUnitId: string | null;
  problemUnitIds: ReadonlySet<string>;
  /** Opens a lesson, or for a quiz one of its two views. */
  onSelectUnit: (unit: Unit, view?: UnitView) => void;
  /** Opens a lesson "Add to this module" has just made. */
  onAdded: OnAdded;
  /** Opens the outline planner; null while it is the page that is open. */
  onPlanOutline: (() => void) | null;
}) {
  const courseId = course.id;
  const createSection = useCreateSection(courseId);
  const renameSection = useRenameSection(courseId);
  const removeSection = useRemoveSection(courseId);
  const reorderSections = useReorderSections(courseId);
  const reorderUnits = useReorderUnits(courseId);
  // Only the last of these to run: a move that worked clears a failed add.
  const outlineFailure = latestFailure(createSection, reorderUnits, reorderSections);

  const [confirmingSection, setConfirmingSection] = useState<string | null>(null);

  /*
   * "Rename" in a module's menu starts the same inline edit as clicking its
   * title. It waits for the menu to finish closing, because the menu hands
   * focus back to its button as it closes — which would blur the new input
   * and end the edit before anybody typed.
   */
  const titleHandles = useRef(new Map<string, InlineEditableTextHandle>());
  const renameOnClose = useRef<string | null>(null);

  const groups = course.sections.map((section) => ({
    id: section.id,
    items: section.units,
  }));

  function sectionOf(sectionId: string) {
    return course.sections.find((section) => section.id === sectionId);
  }

  const activeSectionId =
    allUnits(course).find((unit) => unit.id === selectedUnitId)?.sectionId ?? null;

  function moveUnitTo(unit: Unit, targetSectionId: string) {
    const target = sectionOf(targetSectionId);
    if (!target) return;
    reorderUnits.mutate({
      sectionId: targetSectionId,
      unitIds: [...target.units.map((item) => item.id), unit.id],
    });
  }

  if (course.sections.length === 0) {
    return (
      <div className="rounded-control border border-dashed border-border px-4 py-6 text-center">
        <p className="text-sm font-medium">Nothing in this course yet</p>
        {onPlanOutline === null ? (
          <p className="pt-1 text-sm text-pretty text-muted-foreground">
            The modules and lessons you are typing appear here once they are built.
          </p>
        ) : (
          <>
            <p className="pt-1 pb-3 text-sm text-pretty text-muted-foreground">
              Type the modules and the lessons in each in one list, then fill the lessons
              in one at a time.
            </p>
            <Button id="add-first-section" size="sm" onClick={onPlanOutline}>
              <ListDashes weight={ICON_WEIGHT} aria-hidden />
              Plan the outline
            </Button>
          </>
        )}
      </div>
    );
  }

  const deleting = confirmingSection === null ? undefined : sectionOf(confirmingSection);
  const deletingLessons = deleting?.units.length ?? 0;

  return (
    <div>
      <SortableGroups
        label="Course outline"
        groups={groups}
        onReorderGroups={(sectionIds) => {
          reorderSections.mutate(sectionIds);
        }}
        onMoveItems={(sectionId, unitIds) => {
          reorderUnits.mutate({ sectionId, unitIds });
        }}
        renderGroupHeader={(sectionId, handle) => {
          const section = sectionOf(sectionId);
          if (!section) return null;
          const index = course.sections.indexOf(section);

          return (
            <div
              // Where the publish checklist's "Show me" lands.
              id={`section-${sectionId}`}
              className="flex scroll-mt-24 items-center gap-0.5 rounded-control py-0.5 transition-shadow duration-300"
            >
              {handle}

              <div className="min-w-0 flex-1">
                <InlineEditableText
                  handle={(titleHandle) => {
                    if (titleHandle) titleHandles.current.set(sectionId, titleHandle);
                    else titleHandles.current.delete(sectionId);
                  }}
                  value={section.title}
                  label={`Module ${String(index + 1)} title`}
                  className="-ml-1 w-full px-1 py-0.5"
                  textClassName="text-sm font-medium"
                  onValueChange={(title) => {
                    if (title.trim().length > 0) {
                      renameSection.mutate({ sectionId, title: title.trim() });
                    }
                  }}
                />
              </div>

              <span className="shrink-0 px-1 text-xs text-muted-foreground tabular-nums">
                {section.units.length}
                <span className="sr-only">
                  {section.units.length === 1 ? " lesson" : " lessons"}
                </span>
              </span>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Actions for ${section.title}`}
                  >
                    <DotsThree weight="bold" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  onCloseAutoFocus={(event) => {
                    const renaming = renameOnClose.current;
                    if (renaming === null) return;
                    renameOnClose.current = null;
                    event.preventDefault();
                    titleHandles.current.get(renaming)?.edit();
                  }}
                >
                  <DropdownMenuItem
                    onSelect={() => {
                      renameOnClose.current = sectionId;
                    }}
                  >
                    <PencilSimple weight={ICON_WEIGHT} aria-hidden />
                    Rename
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={index === 0}
                    onSelect={() => {
                      const ids = course.sections.map((s) => s.id);
                      const next = [...ids];
                      const [moved] = next.splice(index, 1);
                      if (moved) next.splice(index - 1, 0, moved);
                      reorderSections.mutate(next);
                    }}
                  >
                    <ArrowsDownUp weight={ICON_WEIGHT} aria-hidden />
                    Move up
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    disabled={index === course.sections.length - 1}
                    onSelect={() => {
                      const ids = course.sections.map((s) => s.id);
                      const next = [...ids];
                      const [moved] = next.splice(index, 1);
                      if (moved) next.splice(index + 1, 0, moved);
                      reorderSections.mutate(next);
                    }}
                  >
                    <ArrowsDownUp weight={ICON_WEIGHT} aria-hidden />
                    Move down
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => {
                      setConfirmingSection(sectionId);
                    }}
                  >
                    <Trash weight={ICON_WEIGHT} aria-hidden />
                    Delete module
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        }}
        renderItem={(unit, handle) => {
          const Icon = UNIT_ICONS[unit.type];
          const flagged = problemUnitIds.has(unit.id);
          const unstarted = unit.content.type === "PAGE" && isUnstartedPage(unit.content);
          const selected = unit.id === selectedUnitId;
          const section = sectionOf(unit.sectionId);

          return (
            <div
              className={cn(
                "flex items-center gap-0.5 rounded-control transition-colors duration-150",
                selected
                  ? "bg-primary-soft text-primary-soft-foreground"
                  : "hover:bg-muted",
              )}
            >
              {handle}

              <button
                type="button"
                aria-current={selected ? "true" : undefined}
                className="flex min-w-0 flex-1 items-center gap-2 rounded-control py-1.5 text-left text-sm focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
                onClick={() => {
                  onSelectUnit(unit);
                }}
              >
                <Icon
                  size={16}
                  weight={selected ? "fill" : ICON_WEIGHT}
                  aria-hidden
                  className={cn("shrink-0", !selected && "text-muted-foreground")}
                />
                <span className={cn("truncate", selected && "font-medium")}>
                  {unit.title}
                </span>
                <span className="sr-only">{` (${UNIT_LABELS[unit.type]})`}</span>
                {unstarted ? (
                  <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                    Empty
                  </span>
                ) : null}
                {flagged && !unstarted ? (
                  <>
                    <span
                      aria-hidden
                      className="ml-auto size-2 shrink-0 rounded-full bg-warning-foreground"
                      title="This lesson has an item on the publish checklist"
                    />
                    <span className="sr-only">, needs work</span>
                  </>
                ) : null}
              </button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Actions for ${unit.title}`}
                    className="shrink-0"
                  >
                    <DotsThree weight="bold" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {unit.content.type === "QUIZ" ? (
                    <>
                      <DropdownMenuItem
                        onSelect={() => {
                          onSelectUnit(unit, "questions");
                        }}
                      >
                        <Question weight={ICON_WEIGHT} aria-hidden />
                        Edit questions
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onSelect={() => {
                          onSelectUnit(unit, "details");
                        }}
                      >
                        <PencilSimple weight={ICON_WEIGHT} aria-hidden />
                        Edit details
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <DropdownMenuItem
                      onSelect={() => {
                        onSelectUnit(unit);
                      }}
                    >
                      <PencilSimple weight={ICON_WEIGHT} aria-hidden />
                      Edit lesson
                    </DropdownMenuItem>
                  )}

                  {course.sections.length > 1 ? (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuLabel>Move to module</DropdownMenuLabel>
                      {course.sections
                        .filter((candidate) => candidate.id !== section?.id)
                        .map((candidate) => (
                          <DropdownMenuItem
                            key={candidate.id}
                            onSelect={() => {
                              moveUnitTo(unit, candidate.id);
                            }}
                          >
                            {candidate.title}
                          </DropdownMenuItem>
                        ))}
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        }}
        renderEmptyGroup={(sectionId) => (
          <div className="pt-0.5">
            <p className="pb-0.5 pl-8 text-xs text-muted-foreground">No lessons yet</p>
            <AddToSection course={course} sectionId={sectionId} onAdded={onAdded} />
          </div>
        )}
        // Only under the module being worked in: on every module it would
        // put a line of "Add" between each chapter, and the Add button at the
        // top already reaches all of them.
        renderGroupBody={(sectionId) =>
          sectionId === activeSectionId &&
          (sectionOf(sectionId)?.units.length ?? 0) > 0 ? (
            <AddToSection course={course} sectionId={sectionId} onAdded={onAdded} />
          ) : null
        }
      />

      <div className="pt-3">
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-muted-foreground"
          disabled={createSection.isPending}
          onClick={() => {
            createSection.mutate(`Module ${String(course.sections.length + 1)}`);
          }}
        >
          <Plus weight={ICON_WEIGHT} aria-hidden />
          {createSection.isPending ? "Adding…" : "Add a module"}
        </Button>

        {outlineFailure ? (
          <p role="alert" className="pt-2 text-sm text-destructive">
            {outlineFailure.message}
          </p>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmingSection !== null}
        title={`Delete “${deleting?.title ?? "this module"}”?`}
        body={
          deletingLessons === 0
            ? "It has no lessons, so nothing else goes with it."
            : deletingLessons === 1
              ? "Its one lesson goes with it, along with everyone’s progress on it. This cannot be undone."
              : `Its ${formatUnitCount(deletingLessons)} go with it, along with everyone’s progress on them. This cannot be undone.`
        }
        confirmLabel="Delete module"
        pendingLabel="Deleting…"
        pending={removeSection.isPending}
        error={removeSection.error?.message ?? null}
        onConfirm={() => {
          if (confirmingSection === null) return;
          removeSection.mutate(confirmingSection, {
            onSuccess: () => {
              setConfirmingSection(null);
            },
          });
        }}
        onCancel={() => {
          removeSection.reset();
          setConfirmingSection(null);
        }}
      />
    </div>
  );
}
