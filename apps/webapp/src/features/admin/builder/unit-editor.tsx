"use client";

import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { Trash } from "@phosphor-icons/react/dist/ssr";
import {
  useAssignment,
  useRemoveUnit,
  useUpdateAssignmentBrief,
  useUpdateUnit,
} from "@corelearn/api-client";
import type { Unit, UnitContent } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Separator } from "@corelearn/ui/components/separator";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import {
  AssignmentBriefEditor,
  briefOf,
  briefProblem,
  type BriefDraft,
} from "@/features/admin/builder/assignment-brief-editor";
import {
  PART_ICON,
  PART_KINDS,
  PageEditor,
  pageProblem,
} from "@/features/admin/builder/page-editor";
import { newId } from "@/features/admin/builder/block-id";
import { isUnstartedPage, newPart } from "@/features/admin/builder/part-blocks";
import type { PartKind } from "@/features/player/lesson-parts";
import { SurveyEditor, surveyProblem } from "@/features/admin/builder/survey-editor";
import { UploadsReport, useUploadCount } from "@/features/files/uploads-in-progress";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";

/** What the builder needs from whichever editor is open, to save before leaving it. */
export type EditorHandle = {
  /** Saves the draft. Rejects with the error if the save failed. */
  save: () => Promise<void>;
};

type Draft = { title: string; estimate: number; content: UnitContent };

/** Why Save and Discard wait. DECISIONS 287. */
export const STILL_UPLOADING =
  "A file is still uploading. Wait for it to finish, or cancel it, before saving or leaving.";

/**
 * The question a lesson nobody has started opens on: what its first part is.
 * DECISIONS 276.
 *
 * A planned lesson is made as a page with one text block, which used to open
 * as an empty editor and a toolbar of fifteen kinds of block. Asking first
 * means the lesson starts as what the author meant it to be, and the kind of
 * lesson is never asked for twice.
 */
function StarterPicker({ onPick }: { onPick: (kind: PartKind) => void }) {
  return (
    <section
      aria-labelledby="starter-question"
      className="rounded-card border border-border bg-card p-6"
    >
      <h2 id="starter-question" className="font-display text-xl text-balance">
        What does this lesson start with?
      </h2>
      <p className="pt-1 text-sm text-pretty text-muted-foreground">
        Pick its first part. Learners read a lesson as one page, top to bottom, and you
        can add more parts after this one.
      </p>
      <div className="grid gap-3 pt-5 sm:grid-cols-2 2xl:grid-cols-3">
        {PART_KINDS.map((entry) => {
          const Icon = PART_ICON[entry.kind];
          return (
            <button
              key={entry.kind}
              type="button"
              className="flex items-start gap-3 rounded-card border border-border bg-background p-4 text-left transition-colors duration-150 hover:border-primary hover:bg-primary-soft/40 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              onClick={() => {
                onPick(entry.kind);
              }}
            >
              <Icon
                size={22}
                weight={ICON_WEIGHT}
                aria-hidden
                className="mt-0.5 shrink-0 text-primary"
              />
              <span className="flex flex-col gap-1">
                <span className="font-medium">{entry.label}</span>
                <span className="text-sm text-pretty text-muted-foreground">
                  {entry.line}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function draftOf(unit: Unit): Draft {
  return { title: unit.title, estimate: unit.estimatedMinutes, content: unit.content };
}

/**
 * Editing one lesson, in the builder's main pane.
 *
 * Inline rather than in a sheet (decision 211): the outline stays beside it,
 * so moving to the next lesson is one click rather than close-then-open, and
 * the lesson gets the page's width to be written in. The draft is local until
 * Save, so a half-typed URL is never written.
 *
 * Unsaved changes are compared against what was last saved here rather than
 * against the unit as the server returns it: the server may tidy the HTML, and
 * a lesson that still looked changed after saving would ask about it forever.
 *
 * The builder keys this on the unit id, so opening a different lesson starts
 * from that lesson rather than carrying the last one's edits across.
 */
export function UnitEditor({
  unit,
  courseId,
  arriveAt,
  handle,
  onDirtyChange,
  onDeleted,
}: {
  unit: Unit;
  courseId: string;
  /** A block of the page to open at, from the publish checklist. */
  arriveAt?: string | undefined;
  handle?: Ref<EditorHandle>;
  /** Told whenever there starts or stops being something to lose. */
  onDirtyChange: (dirty: boolean) => void;
  onDeleted: () => void;
}) {
  const updateUnit = useUpdateUnit(courseId);
  const removeUnit = useRemoveUnit(courseId);

  // An assignment lesson's brief lives on the assignment row. DECISIONS 235.
  const assignmentId =
    unit.content.type === "ASSIGNMENT" ? unit.content.assignmentId : "";
  const assignment = useAssignment(assignmentId);
  const updateBrief = useUpdateAssignmentBrief(courseId, assignmentId);
  const [savedBrief, setSavedBrief] = useState<BriefDraft | null>(null);
  const [brief, setBrief] = useState<BriefDraft | null>(null);

  // Taken once, when it first arrives — set while rendering, as React suggests
  // for state that starts from data — so a refetch after saving does not throw
  // away whatever has been typed since.
  if (assignment.data && savedBrief === null) {
    const loaded = briefOf(assignment.data);
    setSavedBrief(loaded);
    setBrief(loaded);
  }

  const [saved, setSaved] = useState<Draft>(() => draftOf(unit));
  const [title, setTitle] = useState(unit.title);
  const [minutes, setMinutes] = useState(String(unit.estimatedMinutes));
  const [content, setContent] = useState<UnitContent>(unit.content);
  // Bumped to start the content fields again from the saved copy. The rich
  // text editor holds its own document, so new props alone would not reset it.
  const [revision, setRevision] = useState(0);
  const [justSaved, setJustSaved] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // "Reading" picked for a lesson nobody has started: its text block stays.
  const [readingChosen, setReadingChosen] = useState(false);
  const unstarted = content.type === "PAGE" && isUnstartedPage(content) && !readingChosen;

  const estimate = Math.max(1, Number(minutes) || 1);
  const lessonDirty =
    title !== saved.title ||
    estimate !== saved.estimate ||
    JSON.stringify(content) !== JSON.stringify(saved.content);
  const briefDirty =
    brief !== null &&
    savedBrief !== null &&
    JSON.stringify(brief) !== JSON.stringify(savedBrief);
  const problem =
    content.type === "PAGE"
      ? pageProblem(content)
      : content.type === "SURVEY"
        ? surveyProblem(content)
        : brief !== null && briefDirty
          ? briefProblem(brief)
          : null;
  // An upload still running is something to lose: the lesson has nowhere to
  // put the file until it has an address. COR-29 F04.
  const { uploading, report } = useUploadCount();
  const dirty = lessonDirty || briefDirty || uploading > 0;
  const saving = updateUnit.isPending || updateBrief.isPending;

  useUnsavedChangesWarning(dirty);

  useEffect(() => {
    onDirtyChange(dirty);
  }, [dirty, onDirtyChange]);

  // Leaving clean, whatever the last report was: a deleted or replaced editor
  // has nothing left to lose.
  useEffect(
    () => () => {
      onDirtyChange(false);
    },
    [onDirtyChange],
  );

  async function save() {
    // Refused rather than saved as it stands, which would store the lesson
    // without the video — or, for a new one, with the placeholder.
    if (uploading > 0) throw new Error(STILL_UPLOADING);
    const next: Draft = { title: title.trim(), estimate, content };
    // The lesson unless only the brief changed, so the builder's "save before
    // leaving" still saves an untouched lesson as it always did.
    if (lessonDirty || !briefDirty) {
      await updateUnit.mutateAsync({
        unitId: unit.id,
        input: {
          title: next.title,
          estimatedMinutes: next.estimate,
          content: next.content,
        },
      });
      setSaved(next);
      setTitle(next.title);
    }
    if (brief !== null && briefDirty) {
      const nextBrief = { ...brief, instructions: brief.instructions.trim() };
      await updateBrief.mutateAsync({ unitId: unit.id, input: nextBrief });
      setSavedBrief(nextBrief);
      setBrief(nextBrief);
    }
    setJustSaved(true);
  }

  useImperativeHandle(handle, () => ({ save }));

  function discard() {
    setTitle(saved.title);
    setMinutes(String(saved.estimate));
    setContent(saved.content);
    setBrief(savedBrief);
    setRevision((current) => current + 1);
  }

  return (
    // Not a <form>: the content fields hold upload and toolbar buttons, and any
    // of them left without a type would quietly save the lesson.
    <div className="flex flex-col">
      <div className="space-y-5 pb-6">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]">
          <div>
            <Label htmlFor="unit-title">Title</Label>
            <Input
              id="unit-title"
              value={title}
              className="mt-2"
              onChange={(event) => {
                setTitle(event.target.value);
                setJustSaved(false);
              }}
            />
            {title.trim().length === 0 ? (
              <p role="alert" className="pt-1.5 text-sm text-destructive">
                A lesson needs a title.
              </p>
            ) : null}
          </div>

          <div>
            <Label htmlFor="unit-minutes">How long it takes</Label>
            <div className="mt-2 flex items-center gap-2">
              <Input
                id="unit-minutes"
                type="number"
                min={1}
                value={minutes}
                onChange={(event) => {
                  setMinutes(event.target.value);
                  setJustSaved(false);
                }}
              />
              <span className="text-sm text-muted-foreground">min</span>
            </div>
          </div>
        </div>

        {/* A quiz's details stop at its title and length; its questions are
            the other view, so there is nothing below to divide off. */}
        {unit.type === "QUIZ" ? null : <Separator />}

        {content.type === "PAGE" && unstarted ? (
          <StarterPicker
            onPick={(kind) => {
              if (kind === "reading") {
                setReadingChosen(true);
                return;
              }
              // The stand-in text goes: the lesson starts with what was picked,
              // and its type follows it when it is saved.
              setContent({ type: "PAGE", blocks: newPart(kind, newId).blocks });
              setJustSaved(false);
            }}
          />
        ) : null}

        {content.type === "PAGE" && !unstarted ? (
          <UploadsReport value={report}>
            <PageEditor
              key={revision}
              content={content}
              arriveAt={arriveAt}
              onChange={(next) => {
                // A page that is one video takes about as long as the video;
                // it can still be changed by hand afterwards.
                const [only] = next.blocks;
                const [before] = content.blocks;
                if (
                  next.blocks.length === 1 &&
                  only?.kind === "VIDEO" &&
                  before?.kind === "VIDEO" &&
                  only.durationSeconds !== before.durationSeconds
                ) {
                  setMinutes(String(Math.max(1, Math.ceil(only.durationSeconds / 60))));
                }
                setContent(next);
                setJustSaved(false);
              }}
            />
          </UploadsReport>
        ) : null}

        {content.type === "SURVEY" ? (
          <SurveyEditor
            key={revision}
            content={content}
            onChange={(next) => {
              setContent(next);
              setJustSaved(false);
            }}
          />
        ) : null}

        {unit.type === "ASSIGNMENT" ? (
          brief !== null ? (
            <AssignmentBriefEditor
              draft={brief}
              onChange={(next) => {
                setBrief(next);
                setJustSaved(false);
              }}
            />
          ) : assignment.isError ? (
            <p role="alert" className="text-sm text-destructive">
              The brief could not load. {assignment.error.message}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">Loading the brief…</p>
          )
        ) : null}
      </div>

      {/*
        Pinned to the bottom of the window, so Save is in reach at the end of a
        long lesson as well as at the start of one.
      */}
      <div className="sticky bottom-0 border-t border-border bg-background/95 py-3 backdrop-blur">
        {problem ? (
          <p role="alert" className="pb-2 text-sm text-destructive">
            {problem}
          </p>
        ) : uploading > 0 ? (
          <p role="status" className="pb-2 text-sm text-muted-foreground">
            {STILL_UPLOADING}
          </p>
        ) : updateUnit.error ? (
          <p role="alert" className="pb-2 text-sm text-destructive">
            {updateUnit.error.message}
          </p>
        ) : updateBrief.error ? (
          <p role="alert" className="pb-2 text-sm text-destructive">
            {updateBrief.error.message}
          </p>
        ) : null}
        {removeUnit.error ? (
          <p role="alert" className="pb-2 text-sm text-destructive">
            {removeUnit.error.message}
          </p>
        ) : null}

        {confirmingDelete ? (
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex-1 text-sm">
              Delete this lesson? Everyone&rsquo;s progress on it goes too.
            </p>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={removeUnit.isPending}
              onClick={() => {
                // Awaited rather than given an onSuccess: the course comes back
                // without this lesson, which unmounts this editor, and a
                // callback passed to mutate() does not fire after an unmount.
                removeUnit
                  .mutateAsync(unit.id)
                  .then(onDeleted)
                  .catch(() => undefined);
              }}
            >
              {removeUnit.isPending ? "Deleting…" : "Yes, delete it"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setConfirmingDelete(false);
              }}
            >
              Keep it
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              disabled={
                !dirty ||
                title.trim().length === 0 ||
                problem !== null ||
                saving ||
                uploading > 0
              }
              onClick={() => {
                // The error is on the mutation and shown above; nothing to add.
                save().catch(() => undefined);
              }}
            >
              {saving ? "Saving…" : "Save"}
            </Button>
            {dirty ? (
              // Not while uploading: starting the fields again would drop the
              // upload with them, silently. Its own Cancel stops it.
              <Button
                type="button"
                variant="ghost"
                disabled={uploading > 0}
                onClick={discard}
              >
                Discard changes
              </Button>
            ) : null}
            <p aria-live="polite" className="text-sm text-muted-foreground">
              {dirty ? "Unsaved changes" : justSaved ? "Saved" : ""}
            </p>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="ml-auto text-destructive hover:text-destructive"
              onClick={() => {
                setConfirmingDelete(true);
              }}
            >
              <Trash weight={ICON_WEIGHT} aria-hidden />
              Delete lesson
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
