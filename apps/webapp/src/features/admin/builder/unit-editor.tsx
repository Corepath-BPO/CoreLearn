"use client";

import { useEffect, useImperativeHandle, useState, type Ref } from "react";
import { Trash } from "@phosphor-icons/react/dist/ssr";
import { useRemoveUnit, useUpdateUnit } from "@corelearn/api-client";
import type { Unit, UnitContent } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Separator } from "@corelearn/ui/components/separator";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { PageEditor, pageProblem } from "@/features/admin/builder/page-editor";
import { SurveyEditor, surveyProblem } from "@/features/admin/builder/survey-editor";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";

/** What the builder needs from whichever editor is open, to save before leaving it. */
export type EditorHandle = {
  /** Saves the draft. Rejects with the error if the save failed. */
  save: () => Promise<void>;
};

type Draft = { title: string; estimate: number; content: UnitContent };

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
  handle,
  onDirtyChange,
  onDeleted,
}: {
  unit: Unit;
  courseId: string;
  handle?: Ref<EditorHandle>;
  /** Told whenever there starts or stops being something to lose. */
  onDirtyChange: (dirty: boolean) => void;
  onDeleted: () => void;
}) {
  const updateUnit = useUpdateUnit(courseId);
  const removeUnit = useRemoveUnit(courseId);

  const [saved, setSaved] = useState<Draft>(() => draftOf(unit));
  const [title, setTitle] = useState(unit.title);
  const [minutes, setMinutes] = useState(String(unit.estimatedMinutes));
  const [content, setContent] = useState<UnitContent>(unit.content);
  // Bumped to start the content fields again from the saved copy. The rich
  // text editor holds its own document, so new props alone would not reset it.
  const [revision, setRevision] = useState(0);
  const [justSaved, setJustSaved] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const estimate = Math.max(1, Number(minutes) || 1);
  const problem =
    content.type === "PAGE"
      ? pageProblem(content)
      : content.type === "SURVEY"
        ? surveyProblem(content)
        : null;
  const dirty =
    title !== saved.title ||
    estimate !== saved.estimate ||
    JSON.stringify(content) !== JSON.stringify(saved.content);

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
    const next: Draft = { title: title.trim(), estimate, content };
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
    setJustSaved(true);
  }

  useImperativeHandle(handle, () => ({ save }));

  function discard() {
    setTitle(saved.title);
    setMinutes(String(saved.estimate));
    setContent(saved.content);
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

        {content.type === "PAGE" ? (
          <PageEditor
            key={revision}
            content={content}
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
          <div className="rounded-card border border-border bg-muted p-4">
            <p className="font-medium">The brief</p>
            <p className="max-w-reading pt-1 text-sm text-pretty text-muted-foreground">
              The brief and what learners may hand in live on the assignment record. There
              is no editor for them yet — what is seeded is what learners see.
            </p>
          </div>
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
        ) : updateUnit.error ? (
          <p role="alert" className="pb-2 text-sm text-destructive">
            {updateUnit.error.message}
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
                updateUnit.isPending
              }
              onClick={() => {
                // The error is on the mutation and shown above; nothing to add.
                save().catch(() => undefined);
              }}
            >
              {updateUnit.isPending ? "Saving…" : "Save"}
            </Button>
            {dirty ? (
              <Button type="button" variant="ghost" onClick={discard}>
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
