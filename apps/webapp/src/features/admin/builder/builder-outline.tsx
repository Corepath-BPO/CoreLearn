"use client";

import { useState } from "react";
import {
  ArrowsDownUp,
  DotsThree,
  PencilSimple,
  Plus,
  Trash,
  Warning,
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
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@corelearn/ui/components/dropdown-menu";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { InlineEditableText } from "@corelearn/ui/components/inline-editable-text";
import { SortableGroups } from "@corelearn/ui/components/sortable-groups";
import { NoCoursesIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { ConfirmDialog } from "@corelearn/ui/components/confirm-dialog";
import { formatDuration, formatUnitCount } from "@corelearn/ui/lib/format";
import { cn } from "@corelearn/ui/lib/utils";

import { UNIT_ICONS, UNIT_LABELS, UNIT_TYPES } from "@/features/admin/builder/unit-icons";

/** "Add a lesson", as a menu of the seven types. */
function AddUnitMenu({
  sectionId,
  courseId,
  compact,
}: {
  sectionId: string;
  courseId: string;
  compact?: boolean;
}) {
  const createUnit = useCreateUnit(courseId);

  function add(type: UnitType) {
    createUnit.mutate({
      sectionId: toId(sectionId),
      title: `New ${UNIT_LABELS[type].toLowerCase()}`,
      type,
    });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={compact ? "outline" : "ghost"} size="sm">
          <Plus weight={ICON_WEIGHT} aria-hidden />
          Add a lesson
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>What kind?</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {UNIT_TYPES.map((type) => {
          const Icon = UNIT_ICONS[type];
          return (
            <DropdownMenuItem
              key={type}
              onSelect={() => {
                add(type);
              }}
            >
              <Icon weight={ICON_WEIGHT} aria-hidden />
              {UNIT_LABELS[type]}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * The course outline, as the thing you build it with.
 *
 * Drag moves lessons inside a section and between sections, and moves whole
 * sections. Everything a drag can do is also in the lesson's menu, because
 * dnd-kit's keyboard sensor cannot cross containers and "use a mouse" is not
 * an acceptable answer to that.
 */
export function BuilderOutline({
  course,
  problemUnitIds,
  onEditUnit,
  onEditQuiz,
}: {
  course: CourseDetail;
  problemUnitIds: ReadonlySet<string>;
  onEditUnit: (unit: Unit) => void;
  onEditQuiz: (quizId: string, unitTitle: string) => void;
}) {
  const courseId = course.id;
  const createSection = useCreateSection(courseId);
  const renameSection = useRenameSection(courseId);
  const removeSection = useRemoveSection(courseId);
  const reorderSections = useReorderSections(courseId);
  const reorderUnits = useReorderUnits(courseId);

  const [confirmingSection, setConfirmingSection] = useState<string | null>(null);

  const groups = course.sections.map((section) => ({
    id: section.id,
    items: section.units,
  }));

  function sectionOf(sectionId: string) {
    return course.sections.find((section) => section.id === sectionId);
  }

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
      <EmptyState
        illustration={<NoCoursesIllustration />}
        title="Nothing in this course yet"
        body="Start with a section — a chapter heading learners will see — then add lessons to it."
        action={
          <Button
            id="add-first-section"
            disabled={createSection.isPending}
            onClick={() => {
              createSection.mutate("Section 1");
            }}
          >
            <Plus weight={ICON_WEIGHT} aria-hidden />
            {createSection.isPending ? "Adding…" : "Add the first section"}
          </Button>
        }
      />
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
              className="flex scroll-mt-24 items-center gap-2 rounded-t-card border-b border-border px-3 py-2.5 transition-shadow duration-300"
            >
              {handle}

              <div className="min-w-0 flex-1">
                <p className="text-xs text-muted-foreground">
                  Section {index + 1} ·{" "}
                  {section.units.length === 1
                    ? "1 lesson"
                    : `${String(section.units.length)} lessons`}
                </p>
                <InlineEditableText
                  value={section.title}
                  label={`Section ${String(index + 1)} title`}
                  textClassName="font-display text-lg"
                  onValueChange={(title) => {
                    if (title.trim().length > 0) {
                      renameSection.mutate({ sectionId, title: title.trim() });
                    }
                  }}
                />
              </div>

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
                <DropdownMenuContent align="end">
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
          const section = sectionOf(unit.sectionId);

          return (
            <div
              className={cn(
                "flex items-center gap-2 rounded-card border bg-background px-2 py-2",
                flagged ? "border-warning-foreground/40" : "border-border",
              )}
            >
              {handle}

              <span
                aria-hidden
                className="flex size-8 shrink-0 items-center justify-center rounded-control bg-muted text-muted-foreground"
              >
                <Icon size={16} weight={ICON_WEIGHT} />
              </span>

              <button
                type="button"
                className="min-w-0 flex-1 text-left"
                onClick={() => {
                  onEditUnit(unit);
                }}
              >
                <span className="block truncate font-medium">{unit.title}</span>
                <span className="block text-xs text-muted-foreground">
                  {UNIT_LABELS[unit.type]} · {formatDuration(unit.estimatedMinutes)}
                </span>
              </button>

              {flagged ? (
                <span
                  className="flex shrink-0 items-center gap-1 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-medium text-warning-foreground"
                  title="This lesson has an item on the publish checklist"
                >
                  <Warning size={12} weight={ICON_WEIGHT} aria-hidden />
                  Needs work
                </span>
              ) : null}

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Actions for ${unit.title}`}
                  >
                    <DotsThree weight="bold" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() => {
                      onEditUnit(unit);
                    }}
                  >
                    <PencilSimple weight={ICON_WEIGHT} aria-hidden />
                    Edit lesson
                  </DropdownMenuItem>

                  {unit.content.type === "QUIZ" ? (
                    <DropdownMenuItem
                      onSelect={() => {
                        if (unit.content.type === "QUIZ") {
                          onEditQuiz(unit.content.quizId, unit.title);
                        }
                      }}
                    >
                      <PencilSimple weight={ICON_WEIGHT} aria-hidden />
                      Edit questions
                    </DropdownMenuItem>
                  ) : null}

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
          <div className="rounded-card border border-dashed border-border px-4 py-6 text-center">
            <p className="text-sm text-muted-foreground">Nothing in this section yet.</p>
            <div className="pt-2">
              <AddUnitMenu sectionId={sectionId} courseId={courseId} compact />
            </div>
          </div>
        )}
        renderGroupBody={(sectionId) => (
          <div className="pt-2">
            <AddUnitMenu sectionId={sectionId} courseId={courseId} />
          </div>
        )}
      />

      <div className="flex flex-wrap items-center gap-3 pt-4">
        <Button
          variant="outline"
          disabled={createSection.isPending}
          onClick={() => {
            createSection.mutate(`Section ${String(course.sections.length + 1)}`);
          }}
        >
          <Plus weight={ICON_WEIGHT} aria-hidden />
          {createSection.isPending ? "Adding…" : "Add a section"}
        </Button>

        {(reorderUnits.error ?? reorderSections.error) ? (
          <p role="alert" className="text-sm text-destructive">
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
