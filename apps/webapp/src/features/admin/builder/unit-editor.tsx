"use client";

import { useState } from "react";
import { ArrowSquareOut, Trash } from "@phosphor-icons/react/dist/ssr";
import { useRemoveUnit, useUpdateUnit } from "@corelearn/api-client";
import type { Unit, UnitContent } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { Input } from "@corelearn/ui/components/input";
import { Label } from "@corelearn/ui/components/label";
import { Separator } from "@corelearn/ui/components/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@corelearn/ui/components/sheet";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

import { UNIT_LABELS } from "@/features/admin/builder/unit-icons";
import { UnitContentEditor } from "@/features/admin/builder/unit-content-editor";
import { useUnsavedChangesWarning } from "@/lib/use-unsaved-changes";

/**
 * Editing one lesson.
 *
 * A sheet rather than a route: the outline is the context you are editing
 * against, and losing it to navigate into a lesson makes reordering and
 * editing feel like two different jobs. The draft is local until Save, so a
 * half-typed URL is never written and Cancel actually cancels.
 *
 * The sheet is keyed on the unit id by its caller, so opening a different
 * lesson remounts it with that lesson's draft rather than carrying the last
 * one's edits across.
 */
export function UnitEditor({
  unit,
  courseId,
  courseSlug,
  onClose,
}: {
  unit: Unit;
  courseId: string;
  courseSlug: string;
  onClose: () => void;
}) {
  const updateUnit = useUpdateUnit(courseId);
  const removeUnit = useRemoveUnit(courseId);

  const [title, setTitle] = useState(unit.title);
  const [minutes, setMinutes] = useState(String(unit.estimatedMinutes));
  const [content, setContent] = useState<UnitContent>(unit.content);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  const estimate = Math.max(1, Number(minutes) || 1);
  const dirty =
    title !== unit.title ||
    estimate !== unit.estimatedMinutes ||
    JSON.stringify(content) !== JSON.stringify(unit.content);

  useUnsavedChangesWarning(dirty);

  /**
   * Closing on unsaved edits asks first.
   *
   * The sheet closes on Escape, on the X and on a click outside it, so the
   * question has to be asked from `onOpenChange` rather than from the Cancel
   * button — otherwise the three easiest ways out are the three that lose the
   * work. A clean sheet closes without a word.
   */
  function requestClose() {
    if (dirty) setConfirmingDiscard(true);
    else onClose();
  }

  function save() {
    if (title.trim().length === 0) return;
    updateUnit.mutate(
      {
        unitId: unit.id,
        input: { title: title.trim(), estimatedMinutes: estimate, content },
      },
      { onSuccess: onClose },
    );
  }

  return (
    <Sheet
      open
      onOpenChange={(next) => {
        if (!next) requestClose();
      }}
    >
      <SheetContent className="flex w-full flex-col gap-0 overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>Edit lesson</SheetTitle>
          <SheetDescription>
            {UNIT_LABELS[unit.type]} · changes save when you press Save.
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-5 px-4 pb-4">
          <div>
            <Label htmlFor="unit-title">Title</Label>
            <Input
              id="unit-title"
              value={title}
              className="mt-2"
              onChange={(event) => {
                setTitle(event.target.value);
              }}
            />
            {title.trim().length === 0 ? (
              <p role="alert" className="pt-1.5 text-sm text-destructive">
                A lesson needs a title.
              </p>
            ) : null}
          </div>

          <div className="max-w-40">
            <Label htmlFor="unit-minutes">How long it takes</Label>
            <div className="mt-2 flex items-center gap-2">
              <Input
                id="unit-minutes"
                type="number"
                min={1}
                value={minutes}
                onChange={(event) => {
                  setMinutes(event.target.value);
                }}
              />
              <span className="text-sm text-muted-foreground">min</span>
            </div>
          </div>

          <Separator />

          <UnitContentEditor
            content={content}
            onChange={(next) => {
              // A video's length is how long it takes, near enough; it can
              // still be changed by hand afterwards.
              if (
                next.type === "VIDEO" &&
                content.type === "VIDEO" &&
                next.durationSeconds !== content.durationSeconds
              ) {
                setMinutes(String(Math.max(1, Math.ceil(next.durationSeconds / 60))));
              }
              setContent(next);
            }}
          />

          {unit.type === "QUIZ" || unit.type === "ASSIGNMENT" ? (
            <div className="rounded-card border border-border bg-muted p-4">
              <p className="font-medium">
                {unit.type === "QUIZ" ? "Questions" : "The brief"}
              </p>
              <p className="max-w-reading pt-1 text-sm text-pretty text-muted-foreground">
                {unit.type === "QUIZ"
                  ? "Questions are edited on the quiz itself — close this and use Edit questions on the lesson row."
                  : "The brief and what learners may hand in live on the assignment record. There is no editor for them yet — what is seeded is what learners see."}
              </p>
            </div>
          ) : null}

          {updateUnit.error ? (
            <p role="alert" className="text-sm text-destructive">
              {updateUnit.error.message}
            </p>
          ) : null}
          {removeUnit.error ? (
            <p role="alert" className="text-sm text-destructive">
              {removeUnit.error.message}
            </p>
          ) : null}
        </div>

        <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border p-4">
          {confirmingDiscard ? (
            <div className="w-full space-y-3 rounded-card border border-border bg-muted p-3">
              <p role="alert" className="text-sm text-pretty">
                This lesson has changes you have not saved.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  onClick={() => {
                    setConfirmingDiscard(false);
                    save();
                  }}
                >
                  Save them
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setConfirmingDiscard(false);
                  }}
                >
                  Keep editing
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={onClose}
                >
                  Throw them away
                </Button>
              </div>
            </div>
          ) : null}

          <Button onClick={save} disabled={!dirty || updateUnit.isPending}>
            {updateUnit.isPending ? "Saving…" : "Save"}
          </Button>
          <Button variant="ghost" onClick={requestClose}>
            Cancel
          </Button>

          <Button variant="ghost" size="sm" asChild className="ml-auto">
            <a
              href={`/learn/${courseSlug}/${unit.id}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Preview
              <ArrowSquareOut weight={ICON_WEIGHT} aria-hidden />
            </a>
          </Button>

          {confirmingDelete ? (
            <div className="flex w-full items-center gap-2 pt-2">
              <p className="flex-1 text-sm">
                Delete this lesson? Everyone&rsquo;s progress on it goes too.
              </p>
              <Button
                size="sm"
                variant="destructive"
                disabled={removeUnit.isPending}
                onClick={() => {
                  removeUnit.mutate(unit.id, { onSuccess: onClose });
                }}
              >
                {removeUnit.isPending ? "Deleting…" : "Yes, delete it"}
              </Button>
              <Button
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
            <Button
              variant="ghost"
              size="sm"
              className="text-destructive hover:text-destructive"
              onClick={() => {
                setConfirmingDelete(true);
              }}
            >
              <Trash weight={ICON_WEIGHT} aria-hidden />
              Delete
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
