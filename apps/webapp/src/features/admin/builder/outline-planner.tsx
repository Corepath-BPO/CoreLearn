"use client";

import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type KeyboardEvent,
  type Ref,
} from "react";
import { ArrowDown, ArrowUp, Info, Plus, Trash } from "@phosphor-icons/react/dist/ssr";
import { usePlanOutline } from "@corelearn/api-client";
import type { CourseDetail, PlannedUnitType } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { ConfirmDialog } from "@corelearn/ui/components/confirm-dialog";
import { Input } from "@corelearn/ui/components/input";
import { PageHeader } from "@corelearn/ui/components/page-header";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@corelearn/ui/components/select";
import { formatUnitCount } from "@corelearn/ui/lib/format";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { cn } from "@corelearn/ui/lib/utils";

import { newId } from "@/features/admin/builder/block-id";
import {
  changesOutline,
  contentsLine,
  draftOf,
  lessonsRemovedBy,
  modulesRemovedBy,
  newDraftLesson,
  newLessonCount,
  requestOf,
  totalsLine,
  type DraftLesson,
  type DraftModule,
} from "@/features/admin/builder/outline-plan";
import type { EditorHandle } from "@/features/admin/builder/unit-editor";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";

const KIND_LABEL: Record<PlannedUnitType, string> = {
  TEXT: "Lesson",
  QUIZ: "Quiz",
  ASSIGNMENT: "Assignment",
  SURVEY: "Survey",
};

function moveIn<T>(items: readonly T[], index: number, delta: -1 | 1): T[] {
  const target = index + delta;
  if (target < 0 || target >= items.length) return [...items];
  const next = [...items];
  const [moved] = next.splice(index, 1);
  if (moved !== undefined) next.splice(target, 0, moved);
  return next;
}

/**
 * Planning the outline: every module and lesson typed in one list, then built
 * in one go. DECISIONS 276.
 *
 * A new course opens here, so it starts as a table of contents rather than as
 * "Add a section, then add a lesson, then pick what kind" nine times over.
 * Enter in a lesson's title adds the next one below it, the way a list is
 * typed anywhere else; Enter in a module's title goes on to its first lesson. Opened again on a course with lessons, the same list
 * renames, reorders and adds; one that leaves a lesson out asks first, since
 * that lesson goes with everyone's progress on it.
 */
export function OutlinePlanner({
  course,
  handle,
  onDirtyChange,
  onDone,
  onSkip,
}: {
  course: CourseDetail;
  handle?: Ref<EditorHandle>;
  onDirtyChange: (dirty: boolean) => void;
  /** After building: the course as it now is, and the first lesson it made, if any. */
  onDone: (course: CourseDetail, firstNewUnitId: string | null) => void;
  onSkip: () => void;
}) {
  const plan = usePlanOutline(course.id);
  const [draft, setDraft] = useState<DraftModule[]>(() => draftOf(course, newId));
  const [confirming, setConfirming] = useState(false);
  // The line to type in next, focused as soon as it is drawn.
  const focusNext = useRef<string | null>(null);

  const request = requestOf(draft);
  const dirty = changesOutline(course, request);
  const removedLessons = lessonsRemovedBy(course, request);
  const removedModules = modulesRemovedBy(course, request);
  const removes = removedLessons.length > 0 || removedModules.length > 0;
  const fresh = course.unitCount === 0;
  const lessonTotal = request.reduce((sum, module) => sum + module.lessons.length, 0);

  useUnsavedChangesWarning(dirty);

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(
    () => () => {
      onDirtyChange(false);
    },
    [onDirtyChange],
  );

  /** A line's input: a lesson added with Enter or a button is typed in straight away. */
  function lineRef(key: string) {
    return (element: HTMLInputElement | null) => {
      if (element === null || focusNext.current !== key) return;
      focusNext.current = null;
      element.focus();
    };
  }

  async function build() {
    const before = new Set(course.sections.flatMap((s) => s.units.map((u) => u.id)));
    const next = await plan.mutateAsync(request);
    const firstNew =
      next.sections.flatMap((s) => s.units).find((unit) => !before.has(unit.id)) ?? null;
    onDone(next, firstNew?.id ?? null);
  }

  useImperativeHandle(handle, () => ({
    save: async () => {
      // Deleting is asked about here, not from the builder's "save first?".
      if (removes) {
        throw new Error(
          "This outline deletes lessons. Save it from the outline, where it asks first.",
        );
      }
      await build();
    },
  }));

  function setModule(index: number, change: (module: DraftModule) => DraftModule) {
    setDraft((current) =>
      current.map((entry, at) => (at === index ? change(entry) : entry)),
    );
  }

  function setLesson(
    moduleIndex: number,
    lessonIndex: number,
    change: (lesson: DraftLesson) => DraftLesson,
  ) {
    setModule(moduleIndex, (module) => ({
      ...module,
      lessons: module.lessons.map((lesson, at) =>
        at === lessonIndex ? change(lesson) : lesson,
      ),
    }));
  }

  function addLesson(moduleIndex: number, at: number) {
    const lesson = newDraftLesson(newId());
    setModule(moduleIndex, (entry) => ({
      ...entry,
      lessons: [...entry.lessons.slice(0, at), lesson, ...entry.lessons.slice(at)],
    }));
    focusNext.current = lesson.key;
  }

  function removeLesson(moduleIndex: number, lessonIndex: number) {
    const previous = draft[moduleIndex]?.lessons[lessonIndex - 1];
    setModule(moduleIndex, (current) => ({
      ...current,
      lessons: current.lessons.filter((_lesson, at) => at !== lessonIndex),
    }));
    if (previous) focusNext.current = previous.key;
  }

  function addModule() {
    const added: DraftModule = {
      key: newId(),
      id: null,
      title: "",
      lessons: [newDraftLesson(newId())],
    };
    setDraft((current) => [...current, added]);
    focusNext.current = added.key;
  }

  function onLessonKey(
    event: KeyboardEvent<HTMLInputElement>,
    moduleIndex: number,
    lessonIndex: number,
    lesson: DraftLesson,
  ) {
    if (event.key === "Enter") {
      event.preventDefault();
      addLesson(moduleIndex, lessonIndex + 1);
      return;
    }
    // Backspace in a new, empty line takes the line away, as in any list.
    if (event.key === "Backspace" && lesson.id === null && lesson.title === "") {
      event.preventDefault();
      removeLesson(moduleIndex, lessonIndex);
    }
  }

  /** Enter in a module's title goes on to its first lesson, adding one if it has none. */
  function onModuleKey(event: KeyboardEvent<HTMLInputElement>, moduleIndex: number) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const first = draft[moduleIndex]?.lessons[0];
    if (first === undefined) {
      addLesson(moduleIndex, 0);
      return;
    }
    document.getElementById(`lesson-${first.key}`)?.focus();
  }

  function submit() {
    if (removes) {
      setConfirming(true);
      return;
    }
    // The error stays on the mutation and is shown above the buttons.
    build().catch(() => undefined);
  }

  // Lessons are numbered through the course, as learners see them.
  const firstNumber = draft.map((_module, index) =>
    draft.slice(0, index).reduce((sum, module) => sum + module.lessons.length, 1),
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plan the outline"
        description="Type the modules, and the lessons in each. You fill the lessons in next, one at a time. Nothing here is final: you can rename, move and add later."
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Press Enter to go to the next line: from a module to its first lesson, and
            from a lesson to a new one below it.
          </p>

          <ol className="space-y-4" aria-label="Modules">
            {draft.map((module, moduleIndex) => {
              const number = String(moduleIndex + 1);
              return (
                <li
                  key={module.key}
                  aria-label={`Module ${number}`}
                  className="rounded-card border border-border bg-card"
                >
                  <div className="flex items-center gap-3 border-b border-border p-3">
                    <span
                      aria-hidden
                      className="grid size-8 shrink-0 place-items-center rounded-control bg-primary-soft font-display text-sm text-primary-soft-foreground"
                    >
                      {number}
                    </span>
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor={`module-${module.key}`}
                        className="text-xs text-muted-foreground"
                      >
                        Module {number}
                      </label>
                      <Input
                        id={`module-${module.key}`}
                        ref={lineRef(module.key)}
                        value={module.title}
                        placeholder="What this module covers"
                        className="mt-1 h-9 font-medium"
                        onChange={(event) => {
                          setModule(moduleIndex, (current) => ({
                            ...current,
                            title: event.target.value,
                          }));
                        }}
                        onKeyDown={(event) => {
                          onModuleKey(event, moduleIndex);
                        }}
                      />
                    </div>
                    <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">
                      {formatUnitCount(module.lessons.length)}
                    </span>
                    <div className="flex shrink-0 items-center">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Move module ${number} up`}
                        disabled={moduleIndex === 0}
                        onClick={() => {
                          setDraft((current) => moveIn(current, moduleIndex, -1));
                        }}
                      >
                        <ArrowUp weight={ICON_WEIGHT} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Move module ${number} down`}
                        disabled={moduleIndex === draft.length - 1}
                        onClick={() => {
                          setDraft((current) => moveIn(current, moduleIndex, 1));
                        }}
                      >
                        <ArrowDown weight={ICON_WEIGHT} />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove module ${number}`}
                        className="text-destructive hover:text-destructive"
                        onClick={() => {
                          setDraft((current) =>
                            current.filter((_m, at) => at !== moduleIndex),
                          );
                        }}
                      >
                        <Trash weight={ICON_WEIGHT} />
                      </Button>
                    </div>
                  </div>

                  <ol
                    className="space-y-1 p-3"
                    aria-label={`Lessons in module ${number}`}
                  >
                    {module.lessons.map((lesson, lessonIndex) => {
                      const n = String((firstNumber[moduleIndex] ?? 1) + lessonIndex);
                      const name = lesson.title.trim() || "this lesson";
                      return (
                        <li key={lesson.key} className="flex items-center gap-2">
                          <span
                            aria-hidden
                            className="w-6 shrink-0 text-right text-xs text-muted-foreground tabular-nums"
                          >
                            {n}
                          </span>
                          <label htmlFor={`lesson-${lesson.key}`} className="sr-only">
                            Lesson {n} title
                          </label>
                          <Input
                            id={`lesson-${lesson.key}`}
                            ref={lineRef(lesson.key)}
                            value={lesson.title}
                            placeholder={lesson.original ?? "Lesson title"}
                            className="h-9 min-w-0 flex-1"
                            onChange={(event) => {
                              setLesson(moduleIndex, lessonIndex, (current) => ({
                                ...current,
                                title: event.target.value,
                              }));
                            }}
                            onKeyDown={(event) => {
                              onLessonKey(event, moduleIndex, lessonIndex, lesson);
                            }}
                          />
                          <Select
                            value={lesson.type}
                            // A lesson already built stays what it was made as:
                            // its content is a page, a quiz or a brief.
                            disabled={lesson.id !== null}
                            onValueChange={(value) => {
                              setLesson(moduleIndex, lessonIndex, (current) => ({
                                ...current,
                                type: value as PlannedUnitType,
                              }));
                            }}
                          >
                            <SelectTrigger
                              aria-label={`What lesson ${n} is`}
                              size="sm"
                              className={cn(
                                "h-9 w-32 shrink-0",
                                // Marked, not faded: the select's own dark
                                // background would otherwise win, and dim text
                                // on it reads as disabled.
                                lesson.type !== "TEXT" &&
                                  "border-primary/50 bg-primary-soft font-medium text-foreground dark:bg-primary-soft dark:hover:bg-primary-soft",
                              )}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {(Object.keys(KIND_LABEL) as PlannedUnitType[]).map(
                                (type) => (
                                  <SelectItem key={type} value={type}>
                                    {KIND_LABEL[type]}
                                  </SelectItem>
                                ),
                              )}
                            </SelectContent>
                          </Select>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Remove ${name}`}
                            className="shrink-0 text-muted-foreground hover:text-destructive"
                            onClick={() => {
                              removeLesson(moduleIndex, lessonIndex);
                            }}
                          >
                            <Trash weight={ICON_WEIGHT} />
                          </Button>
                        </li>
                      );
                    })}
                    <li>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="ml-6 text-muted-foreground"
                        onClick={() => {
                          addLesson(moduleIndex, module.lessons.length);
                        }}
                      >
                        <Plus weight={ICON_WEIGHT} aria-hidden />
                        Add a lesson to module {number}
                      </Button>
                    </li>
                  </ol>
                </li>
              );
            })}
          </ol>

          <Button type="button" variant="outline" onClick={addModule}>
            <Plus weight={ICON_WEIGHT} aria-hidden />
            Add a module
          </Button>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-[5.5rem]">
          <section
            aria-labelledby="outline-preview"
            className="rounded-card border border-border bg-card p-4"
          >
            <h2 id="outline-preview" className="font-medium">
              What learners will see
            </h2>
            <p className="pt-0.5 text-sm text-muted-foreground">
              On the course home, before they start.
            </p>
            <p className="pt-3 text-sm font-medium">{totalsLine(request)}</p>
            <ol className="mt-2 divide-y divide-border text-sm">
              {request.map((module, index) => (
                <li key={`${String(index)}-${module.title}`} className="flex gap-3 py-2">
                  <span
                    aria-hidden
                    className="font-display text-muted-foreground tabular-nums"
                  >
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-muted-foreground">
                      Module {index + 1}
                    </span>
                    <span className="block truncate font-medium">{module.title}</span>
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {formatUnitCount(module.lessons.length)}
                  </span>
                </li>
              ))}
            </ol>
          </section>

          <section className="flex gap-3 rounded-card border border-border bg-muted p-4 text-sm">
            <Info
              size={18}
              weight={ICON_WEIGHT}
              aria-hidden
              className="mt-0.5 shrink-0 text-muted-foreground"
            />
            <div className="space-y-2 text-pretty">
              <p className="font-medium">Lesson, quiz, assignment or survey</p>
              <p className="text-muted-foreground">
                A lesson is one page that learners scroll down: reading, video, PDF, audio
                or embed, in the order you add them. You choose how it starts when you
                open it.
              </p>
              <p className="text-muted-foreground">
                A quiz, an assignment or a survey opens in its own editor.
              </p>
            </div>
          </section>
        </aside>
      </div>

      <div className="sticky bottom-0 border-t border-border bg-background/95 py-3 backdrop-blur">
        {plan.error ? (
          <p role="alert" className="pb-2 text-sm text-destructive">
            {plan.error.message}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-3">
          <p className="min-w-0 flex-1 text-sm text-pretty text-muted-foreground">
            {fresh
              ? `${contentsLine(request)}. Each is made empty, ready to fill in.`
              : `${contentsLine(request)}. ${
                  newLessonCount(request) === 0
                    ? "Nothing new to make."
                    : // Not "lessons": the new ones may be quizzes or surveys.
                      `${String(newLessonCount(request))} new, made empty.`
                }${removes ? ` ${formatUnitCount(removedLessons.length)} to delete.` : ""}`}
          </p>
          <Button type="button" variant="ghost" onClick={onSkip}>
            {fresh ? "Skip, I will add as I go" : "Cancel"}
          </Button>
          <Button
            type="button"
            disabled={!dirty || plan.isPending || (fresh && lessonTotal === 0)}
            onClick={submit}
          >
            {plan.isPending
              ? "Building…"
              : fresh
                ? `Build ${formatUnitCount(lessonTotal)} and open the first`
                : "Save the outline"}
          </Button>
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        title={
          removedLessons.length === 0
            ? `Delete ${removedModules.length === 1 ? "a module" : `${String(removedModules.length)} modules`}?`
            : `Delete ${formatUnitCount(removedLessons.length)}?`
        }
        body={
          <>
            {removedLessons.length > 0 ? (
              <>
                {removedLessons
                  .slice(0, 5)
                  .map((lesson) => `“${lesson.title}”`)
                  .join(", ")}
                {removedLessons.length > 5
                  ? ` and ${String(removedLessons.length - 5)} more`
                  : ""}{" "}
                {removedLessons.length === 1 ? "goes" : "go"}, along with everyone’s
                progress on {removedLessons.length === 1 ? "it" : "them"}.
              </>
            ) : (
              <>
                {removedModules.map((title) => `“${title}”`).join(", ")}{" "}
                {removedModules.length === 1 ? "goes" : "go"}.
              </>
            )}{" "}
            This cannot be undone.
          </>
        }
        confirmLabel="Delete and save"
        pendingLabel="Saving…"
        pending={plan.isPending}
        error={plan.error?.message ?? null}
        onConfirm={() => {
          build()
            .then(() => {
              setConfirming(false);
            })
            .catch(() => undefined);
        }}
        onCancel={() => {
          plan.reset();
          setConfirming(false);
        }}
      />
    </div>
  );
}
