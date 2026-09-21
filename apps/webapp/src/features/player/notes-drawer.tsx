"use client";

import { useEffect, useRef, useState } from "react";
import { useCreateNote, useUnitNotes } from "@corelearn/api-client";
import { toId } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { Textarea } from "@corelearn/ui/components/textarea";
import { NoNotesIllustration } from "@corelearn/ui/components/illustrations";
import { formatRelativeDay } from "@corelearn/ui/lib/format";

function timestamp(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

/**
 * Notes for the unit being played.
 *
 * On a video or audio unit the current position is captured with the note, so
 * it links back to the moment rather than just the lesson. `focusSignal`
 * changes when the `N` shortcut fires, which moves focus into the textarea —
 * a shortcut that opens a panel without putting the cursor where you are about
 * to type is only half a shortcut.
 */
export function NotesDrawer({
  unitId,
  currentPosition,
  focusSignal,
}: {
  unitId: string;
  /** Null for units with no timeline. */
  currentPosition: number | null;
  focusSignal: number;
}) {
  const notes = useUnitNotes(unitId);
  const createNote = useCreateNote();
  const [body, setBody] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (focusSignal > 0) textareaRef.current?.focus();
  }, [focusSignal]);

  function save() {
    const trimmed = body.trim();
    if (!trimmed) return;

    createNote.mutate(
      { unitId: toId(unitId), body: trimmed, positionSeconds: currentPosition },
      {
        onSuccess: () => {
          setBody("");
        },
      },
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border p-3">
        <label htmlFor="new-note" className="text-sm font-medium">
          New note
          {currentPosition !== null ? (
            <span className="ml-2 font-mono text-xs text-muted-foreground tabular-nums">
              at {timestamp(currentPosition)}
            </span>
          ) : null}
        </label>
        <Textarea
          id="new-note"
          ref={textareaRef}
          value={body}
          onChange={(event) => {
            setBody(event.target.value);
          }}
          onKeyDown={(event) => {
            // Ctrl/Cmd+Enter saves, so a note can be written without reaching
            // for the mouse. Plain Enter stays a newline.
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              save();
            }
          }}
          placeholder="What is worth remembering here?"
          rows={3}
          className="mt-2 resize-none"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">Cmd/Ctrl + Enter to save</p>
          <Button
            size="sm"
            onClick={save}
            disabled={!body.trim() || createNote.isPending}
          >
            {createNote.isPending ? "Saving…" : "Save note"}
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {notes.isPending ? (
          <div className="space-y-3" aria-busy>
            <Skeleton className="h-16 w-full rounded-card" />
            <Skeleton className="h-16 w-full rounded-card" />
          </div>
        ) : notes.error ? (
          <div role="alert" className="py-6 text-center">
            <p className="text-sm">Your notes could not load.</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => void notes.refetch()}
            >
              Try again
            </Button>
          </div>
        ) : notes.data && notes.data.length > 0 ? (
          <ul className="space-y-2">
            {notes.data.map((note) => (
              <li key={note.id} className="rounded-card border border-border bg-card p-3">
                {note.positionSeconds !== null ? (
                  <p className="pb-1 font-mono text-xs text-primary-strong tabular-nums">
                    {timestamp(note.positionSeconds)}
                  </p>
                ) : null}
                <p className="text-sm text-pretty">{note.body}</p>
                <p className="pt-1.5 text-xs text-muted-foreground">
                  {formatRelativeDay(new Date(note.createdAt))}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            size="sm"
            illustration={<NoNotesIllustration size={64} />}
            title="No notes on this lesson"
            body="Notes on a video remember the moment you took them."
          />
        )}
      </div>
    </div>
  );
}
