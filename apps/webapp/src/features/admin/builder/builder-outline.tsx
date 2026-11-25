"use client";

import { useRef, useState } from "react";
import {
  ArrowsDownUp,
  DotsThree,
  PencilSimple,
  Plus,
  Question,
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
import { toId, type CourseDetail, type Unit, type UnitType } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@corelearn/ui/components/dropdown-menu";
import {
  InlineEditableText,
  type InlineEditableTextHandle,
} from "@corelearn/ui/components/inline-editable-text";
import { SortableGroups } from "@corelearn/ui/components/sortable-groups";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { ConfirmDialog } from "@corelearn/ui/components/confirm-dialog";
import { formatUnitCount } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import { allUnits, type UnitView } from "@/features/admin/builder/builder-selection";
import {
  newUnitTitle,
  UNIT_GROUPS,
  UNIT_ICONS,
  UNIT_LABELS,
} from "@/features/admin/builder/unit-icons";

/**
 * Adding a lesson, and handing back the one that was added.
 *
 * The mutation answers with the whole course (decision 059), so the new
 * lesson is whichever id was not there before. The builder opens it, the way
 * picking "Video" and then hunting the outline for "New video" never did.
 *
 * The promise from `mutateAsync`, not `mutate`'s onSuccess: "Add to this
 * section" sits under an empty section, so the lesson it adds can make the
 * button itself go away — and `mutate`'s callbacks are dropped once the
 * component that called it has unmounted. The new lesson then stayed shut.
 */
function useAddUnit(course: CourseDetail, onAdded: (unit: Unit) => void) {
  const createUnit = useCreateUnit(course.id);

  function add(sectionId: string, type: UnitType) {
    const before = new Set(allUnits(course).map((unit) => unit.id));
    createUnit
      .mutateAsync({ sectionId: toId(sectionId), title: newUnitTitle(type), type })
      .then((next) => {
        const added = allUnits(next).find((unit) => !before.has(unit.id));
        if (added) onAdded(added);
      })
      // A failure stays on the mutation, as it did with `mutate`.
      .catch(() => undefined);
  }

  return { add, pending: createUnit.isPending, error: createUnit.error };
}

/** The seven kinds, grouped into reading and doing. Shared by both Add menus. */
function UnitTypeItems({ onPick }: { onPick: (type: UnitType) => void }) {
  return (
    <>
      {UNIT_GROUPS.map((group, index) => (
        <DropdownMenuGroup key={group.label}>
          {index > 0 ? <DropdownMenuSeparator /> : null}
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
            {group.label}
          </DropdownMenuLabel>
          {group.types.map((type) => {
            const Icon = UNIT_ICONS[type];
            return (
              <DropdownMenuItem
                key={type}
                onSelect={() => {
                  onPick(type);
                }}
              >
                <Icon weight={ICON_WEIGHT} aria-hidden />
                {UNIT_LABELS[type]}
              </DropdownMenuItem>
            );
          })}
        </DropdownMenuGroup>
      ))}
    </>
  );
}

/**
 * The one Add button at the top of the outline.
 *
 * A lesson goes into the section you are working in — the open lesson's — or
 * the last one when nothing is open, and the menu says which before you pick.
 * In a course with no sections yet, picking a lesson makes "Section 1" first,
 * rather than offering a choice that would fail.
 */
export function BuilderAddMenu({
  course,
  activeSectionId,
  onAdded,
}: {
  course: CourseDetail;
  /** The open lesson's section, if a lesson is open. */
  activeSectionId: string | null;
  onAdded: (unit: Unit) => void;
}) {
  const createSection = useCreateSection(course.id);
  const addUnit = useAddUnit(course, onAdded);

  const target =
    course.sections.find((section) => section.id === activeSectionId) ??
    course.sections.at(-1);
  const pending = addUnit.pending || createSection.isPending;

  function addSection() {
    createSection.mutate(`Section ${String(course.sections.length + 1)}`);
  }

  function addLesson(type: UnitType) {
    if (target) {
      addUnit.add(target.id, type);
      return;
    }
    createSection.mutate("Section 1", {
      onSuccess: (next) => {
        const first = next.sections[0];
        if (first) addUnit.add(first.id, type);
      },
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" disabled={pending}>
          <Plus weight={ICON_WEIGHT} aria-hidden />
          {pending ? "Adding…" : "Add"}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-pretty">
          {target ? `Adds to “${target.title}”` : "Adds to a new Section 1"}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <UnitTypeItems onPick={addLesson} />
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={addSection}>
          <Plus weight={ICON_WEIGHT} aria-hidden />
          Section
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** "Add to this section", under a section that is empty or being worked in. */
function AddToSection({
  course,
  sectionId,
  onAdded,
}: {
  course: CourseDetail;
  sectionId: string;
  onAdded: (unit: Unit) => void;
}) {
  const addUnit = useAddUnit(course, onAdded);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="h-8 w-full justify-start pl-8 font-normal text-muted-foreground"
          disabled={addUnit.pending}
        >
          <Plus weight={ICON_WEIGHT} aria-hidden />
          {addUnit.pending ? "Adding…" : "Add to this section"}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <UnitTypeItems
          onPick={(type) => {
            addUnit.add(sectionId, type);
          }}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The course outline, pinned beside whatever is being edited.
 *
 * One line per lesson so a whole course fits in view, and the lesson that is
 * open stays lit as you move between them. Drag moves lessons inside a
 * section and between sections, and moves whole sections. Everything a drag
 * can do is also in a menu, because dnd-kit's keyboard sensor cannot cross
 * containers and "use a mouse" is not an acceptable answer to that.
 */
export function BuilderOutline({
  course,
  selectedUnitId,
  problemUnitIds,
  onSelectUnit,
}: {
  course: CourseDetail;
  selectedUnitId: string | null;
  problemUnitIds: ReadonlySet<string>;
  /** Opens a lesson, or for a quiz one of its two views. */
  onSelectUnit: (unit: Unit, view?: UnitView) => void;
}) {
  const courseId = course.id;
  const createSection = useCreateSection(courseId);
  const renameSection = useRenameSection(courseId);
  const removeSection = useRemoveSection(courseId);
  const reorderSections = useReorderSections(courseId);
  const reorderUnits = useReorderUnits(courseId);

  const [confirmingSection, setConfirmingSection] = useState<string | null>(null);

  /*
   * "Rename" in a section's menu starts the same inline edit as clicking its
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
        <p className="pt-1 pb-3 text-sm text-pretty text-muted-foreground">
          Start with a section — a chapter heading learners will see — then add lessons to
          it.
        </p>
        <Button
          id="add-first-section"
          size="sm"
          disabled={createSection.isPending}
          onClick={() => {
            createSection.mutate("Section 1");
          }}
        >
          <Plus weight={ICON_WEIGHT} aria-hidden />
          {createSection.isPending ? "Adding…" : "Add the first section"}
        </Button>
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
                  label={`Section ${String(index + 1)} title`}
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
                    Delete section
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        }}
        renderItem={(unit, handle) => {
          const Icon = UNIT_ICONS[unit.type];
          const flagged = problemUnitIds.has(unit.id);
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
                {flagged ? (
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
                      <DropdownMenuLabel>Move to section</DropdownMenuLabel>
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
            <AddToSection
              course={course}
              sectionId={sectionId}
              onAdded={(unit) => {
                onSelectUnit(unit);
              }}
            />
          </div>
        )}
        // Only under the section being worked in: on every section it would
        // put a line of "Add" between each chapter, and the Add button at the
        // top already reaches all of them.
        renderGroupBody={(sectionId) =>
          sectionId === activeSectionId &&
          (sectionOf(sectionId)?.units.length ?? 0) > 0 ? (
            <AddToSection
              course={course}
              sectionId={sectionId}
              onAdded={(unit) => {
                onSelectUnit(unit);
              }}
            />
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
            createSection.mutate(`Section ${String(course.sections.length + 1)}`);
          }}
        >
          <Plus weight={ICON_WEIGHT} aria-hidden />
          {createSection.isPending ? "Adding…" : "Add a section"}
        </Button>

        {(reorderUnits.error ?? reorderSections.error) ? (
          <p role="alert" className="pt-2 text-sm text-destructive">
            {(reorderUnits.error ?? reorderSections.error)?.message}
          </p>
        ) : null}
      </div>

      <ConfirmDialog
        open={confirmingSection !== null}
        title={`Delete “${deleting?.title ?? "this section"}”?`}
        body={
          deletingLessons === 0
            ? "It has no lessons, so nothing else goes with it."
            : deletingLessons === 1
              ? "Its one lesson goes with it, along with everyone’s progress on it. This cannot be undone."
              : `Its ${formatUnitCount(deletingLessons)} go with it, along with everyone’s progress on them. This cannot be undone.`
        }
        confirmLabel="Delete section"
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
