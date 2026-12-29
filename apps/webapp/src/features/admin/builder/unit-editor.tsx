"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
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
import { cn } from "@corelearn/ui/lib/utils";

import {
  AssignmentBriefEditor,
  briefOf,
  briefProblem,
  type BriefDraft,
} from "@/features/admin/builder/assignment-brief-editor";
import {
  PageEditor,
  focusPageStart,
  pageProblem,
} from "@/features/admin/builder/page-editor";
import { newId } from "@/features/admin/builder/block-id";
import { importNotice, titleAfterImport } from "@/features/admin/builder/lesson-import";
import { LessonStart } from "@/features/admin/builder/lesson-start";
import { blocksOfTemplate } from "@/features/admin/builder/lesson-templates";
import { isUnstartedPage, startedPage } from "@/features/admin/builder/part-blocks";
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
 * Where a lesson nobody has started is, in its editor. DECISIONS 304.
 *
 * - `ask`: it opens on "How do you want to start this lesson?".
 * - `scratch`: an empty page and the bar of blocks. The lesson itself still
 *   holds the one text block every new lesson is made with, because a page
 *   cannot be saved with nothing on it; it is only not shown.
 * - `write`: the editor, on whatever the lesson holds.
 *
 * None of it is stored. A lesson with anything of its own on it is `write`
 * whatever this says.
 */
type Start = "ask" | "scratch" | "write";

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
  startWriting = false,
  handle,
  onDirtyChange,
  onDeleted,
}: {
  unit: Unit;
  courseId: string;
  /** A block of the page to open at, from the publish checklist. */
  arriveAt?: string | undefined;
  /**
   * Whether a lesson nobody has started opens in its editor rather than
   * asking how to start: it was added as a Reading, which is the answer.
   */
  startWriting?: boolean;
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
  const [start, setStart] = useState<Start>(startWriting ? "write" : "ask");
  // What to say about a document just imported, until it is saved or discarded.
  const [imported, setImported] = useState<string | null>(null);
  const isPage = content.type === "PAGE";
  const untouched = content.type === "PAGE" && isUnstartedPage(content);
  const asking = untouched && start === "ask";
  // Where the bar of blocks is drawn: docked under the lesson, so it is in
  // reach wherever the lesson has been scrolled to. A state, not a ref, so the
  // page editor draws it once the dock exists.
  const [blockBar, setBlockBar] = useState<HTMLElement | null>(null);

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

  // Starting a lesson takes away the button that was pressed, and so does
  // Discard when it brings the question back. Focus goes to the heading of
  // what took its place, or a keyboard is sent to the top of the page. Only
  // on the change: opening a lesson should not move focus. DECISIONS 306.
  const wasAsking = useRef(asking);
  useEffect(() => {
    if (wasAsking.current === asking) return;
    wasAsking.current = asking;
    if (asking) document.getElementById("lesson-start")?.focus();
    else focusPageStart();
  }, [asking]);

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
    const next: Draft = {
      title: title.trim(),
      estimate,
      content:
        content.type === "PAGE" && start === "write" ? startedPage(content) : content,
    };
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
      // Unless more was written while it was saving, which is still to save.
      setTitle((current) => (current === title ? next.title : current));
      setContent((current) => (current === content ? next.content : current));
    }
    if (brief !== null && briefDirty) {
      const nextBrief = { ...brief, instructions: brief.instructions.trim() };
      await updateBrief.mutateAsync({ unitId: unit.id, input: nextBrief });
      setSavedBrief(nextBrief);
      setBrief((current) => (current === brief ? nextBrief : current));
    }
    setImported(null);
    setJustSaved(true);
  }

  useImperativeHandle(handle, () => ({ save }));

  function discard() {
    setTitle(saved.title);
    setMinutes(String(saved.estimate));
    setContent(saved.content);
    setBrief(savedBrief);
    setStart(startWriting ? "write" : "ask");
    setImported(null);
    setRevision((current) => current + 1);
  }

  // The one line beside Save: what is stopping it, or where the draft stands.
  const trouble =
    problem ??
    (uploading > 0 ? null : (updateUnit.error?.message ?? updateBrief.error?.message));
  const status = (
    // Beside Save either way: a page lesson has Save on the right, others on the left.
    <div className={cn("min-w-0 text-sm", isPage ? "mr-1 ml-auto" : "flex-1")}>
      {trouble ? (
        <p role="alert" className="text-destructive">
          {trouble}
        </p>
      ) : uploading > 0 ? (
        <p role="status" className="text-muted-foreground">
          {STILL_UPLOADING}
        </p>
      ) : null}
      <p aria-live="polite" className="text-muted-foreground">
        {trouble || uploading > 0
          ? ""
          : dirty
            ? "Unsaved changes"
            : justSaved
              ? "Saved"
              : "No changes to save"}
      </p>
    </div>
  );

  const saveButton = (
    <Button
      type="button"
      // Grey rather than a faded green, whose dark label could not be read on
      // a dark page.
      className="disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100 disabled:shadow-none"
      disabled={
        !dirty || title.trim().length === 0 || problem !== null || saving || uploading > 0
      }
      onClick={() => {
        // The error is on the mutation and shown beside it; nothing to add.
        save().catch(() => undefined);
      }}
    >
      {saving ? "Saving…" : "Save"}
    </Button>
  );

  const discardButton = dirty ? (
    // Not while uploading: starting the fields again would drop the upload
    // with them, silently. Its own Cancel stops it. Nor while saving, when it
    // would put back what the save is replacing.
    <Button
      type="button"
      variant="ghost"
      disabled={uploading > 0 || saving}
      onClick={discard}
    >
      Discard changes
    </Button>
  ) : null;

  const deleteError = removeUnit.error ? (
    <p role="alert" className="pb-2 text-sm text-destructive">
      {removeUnit.error.message}
    </p>
  ) : null;

  const deleteQuestion = (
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
  );

  const deleteButton = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn(
        // Not text-destructive, which is a fill: 4.4:1 as text on a light page.
        "text-tone-red hover:text-tone-red touch:h-11",
        // In a page lesson, its icon lines up with the lesson above it.
        isPage ? "-ml-3" : "ml-auto",
      )}
      onClick={() => {
        setConfirmingDelete(true);
      }}
    >
      <Trash weight={ICON_WEIGHT} aria-hidden />
      Delete lesson
    </Button>
  );

  return (
    // Not a <form>: the content fields hold upload and toolbar buttons, and any
    // of them left without a type would quietly save the lesson.
    <div className="flex flex-1 flex-col">
      {/*
        The bottom of a page lesson belongs to the bar of blocks, so its Save
        is pinned to the top, under the app's own header. DECISIONS 311.
      */}
      {isPage ? (
        <div
          data-slot="lesson-actions"
          className="sticky top-16 z-20 -mt-6 mb-6 flex items-center gap-2 border-b border-border bg-background/95 py-2 backdrop-blur"
        >
          {status}
          {discardButton}
          {saveButton}
        </div>
      ) : null}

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

        {content.type === "PAGE" && asking ? (
          // Inside the report, so Save and leaving wait for a document that
          // is still being read as they do for any upload.
          <UploadsReport value={report}>
            <LessonStart
              onScratch={() => {
                setStart("scratch");
              }}
              onImported={(lesson, fileName) => {
                // As a template: the document's blocks are the lesson's draft,
                // and nothing is saved until Save. DECISIONS 305.
                setContent(lesson.content);
                setTitle((current) => titleAfterImport(current, lesson.title));
                setMinutes(String(lesson.estimatedMinutes));
                setImported(importNotice(fileName, lesson));
                setStart("write");
                setJustSaved(false);
              }}
              onTemplate={(template) => {
                // The stand-in text goes: the lesson is the template's blocks,
                // and its type follows what they lead with when it is saved.
                setContent({ type: "PAGE", blocks: blocksOfTemplate(template, newId) });
                setStart("write");
                setJustSaved(false);
              }}
            />
          </UploadsReport>
        ) : null}

        {content.type === "PAGE" && !asking && imported !== null ? (
          <p
            role="status"
            className="rounded-card border border-border bg-primary-soft/40 px-4 py-3 text-sm text-pretty"
          >
            {imported}
          </p>
        ) : null}

        {content.type === "PAGE" && !asking ? (
          <UploadsReport value={report}>
            <PageEditor
              key={revision}
              // From scratch, the stand-in text is kept out of sight: the page
              // is empty until a block is picked, and that block replaces it.
              content={
                untouched && start === "scratch" ? { ...content, blocks: [] } : content
              }
              arriveAt={arriveAt}
              blockBar={blockBar}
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
                // Whatever was picked is shown from here on, a text block
                // that looks like the stand-in included.
                setStart("write");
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

      {isPage ? (
        <>
          {/*
            Drawn above the dock and after it in the page, so a keyboard gets
            from the lesson to the blocks without passing Delete.
          */}
          {asking ? null : (
            <div
              ref={setBlockBar}
              data-slot="block-dock"
              className="sticky bottom-0 z-20 order-last mt-auto"
            />
          )}
          <div className="border-t border-border pt-5 pb-8">
            {deleteError}
            {confirmingDelete ? deleteQuestion : deleteButton}
          </div>
        </>
      ) : (
        /*
          Pinned to the bottom of the window, so Save is in reach at the end of
          a long lesson as well as at the start of one.
        */
        <div className="sticky bottom-0 border-t border-border bg-background/95 py-3 backdrop-blur">
          {deleteError}
          {confirmingDelete ? (
            deleteQuestion
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {saveButton}
              {discardButton}
              {status}
              {deleteButton}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
