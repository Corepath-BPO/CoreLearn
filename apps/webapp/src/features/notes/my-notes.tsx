"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, PencilSimple, Trash, X } from "@phosphor-icons/react/dist/ssr";
import { useDeleteNote, useNotes, useUpdateNote } from "@corelearn/api-client";
import type { NoteWithContext } from "@corelearn/contracts";

import { Button } from "@corelearn/ui/components/button";
import { EmptyState } from "@corelearn/ui/components/empty-state";
import { PageHeader } from "@corelearn/ui/components/page-header";
import { Skeleton } from "@corelearn/ui/components/skeleton";
import { Textarea } from "@corelearn/ui/components/textarea";
import { NoNotesIllustration } from "@corelearn/ui/components/illustrations";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";
import { formatRelativeDay } from "@corelearn/ui/lib/format";

import { courseHref } from "@/features/course/course-origin";
import { HomeError } from "@/features/home/home-error";

function timestamp(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function NotesSkeleton() {
  return (
    <div className="max-w-2xl space-y-6" aria-busy>
      {[0, 1].map((group) => (
        <div key={group} className="space-y-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-24 w-full rounded-card" />
          <Skeleton className="h-24 w-full rounded-card" />
        </div>
      ))}
    </div>
  );
}

/**
 * One note, which edits in place.
 *
 * Editing in place rather than in a dialog because a note is two lines of
 * text and the surrounding notes are the context you are editing against —
 * a modal would hide exactly what you wanted to look at.
 */
function NoteRow({ note }: { note: NoteWithContext }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note.body);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Moving focus after the Edit button is pressed, rather than `autoFocus`:
  // the point is to follow the action the person just took, not to grab focus
  // whenever the row happens to render.
  useEffect(() => {
    if (editing) textareaRef.current?.focus();
  }, [editing]);

  const updateNote = useUpdateNote();
  const deleteNote = useDeleteNote();

  const href =
    note.positionSeconds === null
      ? `/learn/${note.courseSlug}/${note.unitId}`
      : `/learn/${note.courseSlug}/${note.unitId}?t=${String(Math.floor(note.positionSeconds))}`;

  function save() {
    const trimmed = draft.trim();
    if (!trimmed || trimmed === note.body) {
      setEditing(false);
      setDraft(note.body);
      return;
    }
    updateNote.mutate(
      { noteId: note.id, body: trimmed },
      {
        onSuccess: () => {
          setEditing(false);
        },
      },
    );
  }

  return (
    <li className="rounded-card border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 pb-2 text-sm">
        <Link
          href={href as never}
          className="font-medium text-primary-strong underline-offset-4 hover:underline"
        >
          {note.unitTitle}
        </Link>
        {note.positionSeconds !== null ? (
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            at {timestamp(note.positionSeconds)}
          </span>
        ) : null}
        <span className="ml-auto text-muted-foreground">
          {formatRelativeDay(new Date(note.updatedAt))}
        </span>
      </div>

      {editing ? (
        <div className="space-y-3">
          <label htmlFor={`note-${note.id}`} className="sr-only">
            Edit this note
          </label>
          <Textarea
            id={`note-${note.id}`}
            ref={textareaRef}
            value={draft}
            rows={3}
            onChange={(event) => {
              setDraft(event.target.value);
            }}
          />
          {updateNote.error ? (
            <p role="alert" className="text-sm text-destructive">
              {updateNote.error.message}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={save} disabled={updateNote.isPending}>
              <Check weight={ICON_WEIGHT} aria-hidden />
              {updateNote.isPending ? "Saving…" : "Save"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setEditing(false);
                setDraft(note.body);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="max-w-reading text-pretty whitespace-pre-wrap">{note.body}</p>

          <div className="flex flex-wrap items-center gap-2 pt-3">
            {confirmingDelete ? (
              <>
                <p className="pr-1 text-sm">Delete this note?</p>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={deleteNote.isPending}
                  onClick={() => {
                    deleteNote.mutate(note);
                  }}
                >
                  {deleteNote.isPending ? "Deleting…" : "Yes, delete it"}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setConfirmingDelete(false);
                  }}
                >
                  <X weight={ICON_WEIGHT} aria-hidden />
                  Keep it
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditing(true);
                  }}
                >
                  <PencilSimple weight={ICON_WEIGHT} aria-hidden />
                  Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setConfirmingDelete(true);
                  }}
                >
                  <Trash weight={ICON_WEIGHT} aria-hidden />
                  Delete
                </Button>
              </>
            )}
          </div>

          {deleteNote.error ? (
            <p role="alert" className="pt-2 text-sm text-destructive">
              {deleteNote.error.message}
            </p>
          ) : null}
        </>
      )}
    </li>
  );
}

/**
 * Every note, grouped by course.
 *
 * Grouping by course rather than listing by date because a note is only
 * useful next to the other notes from the same lesson — chronological order
 * across five courses is a list nobody reads twice.
 */
export function MyNotes() {
  const notes = useNotes();

  if (notes.isPending) {
    return (
      <>
        <PageHeader
          title="Notes"
          description="Every note you have taken, grouped by course."
        />
        <NotesSkeleton />
      </>
    );
  }

  if (notes.error) {
    return (
      <>
        <PageHeader title="Notes" />
        <HomeError
          error={notes.error}
          onRetry={() => void notes.refetch()}
          title="Your notes could not load"
        />
      </>
    );
  }

  const all = notes.data ?? [];
  const byCourse = new Map<string, NoteWithContext[]>();
  for (const note of all) {
    const existing = byCourse.get(note.courseId);
    if (existing) existing.push(note);
    else byCourse.set(note.courseId, [note]);
  }

  return (
    <>
      <PageHeader
        title="Notes"
        description="Every note you have taken, grouped by course."
      />

      {all.length === 0 ? (
        <EmptyState
          illustration={<NoNotesIllustration />}
          title="No notes yet"
          body="Press N in any lesson to write one. On a video it saves the moment you were at, so you can jump straight back."
          action={
            <Button asChild>
              <Link href="/learning">Go to My learning</Link>
            </Button>
          }
        />
      ) : (
        <div className="max-w-2xl space-y-8">
          {[...byCourse.values()].map((group) => {
            const first = group[0];
            if (!first) return null;

            return (
              <section key={first.courseId} aria-labelledby={`course-${first.courseId}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
                  <h2 id={`course-${first.courseId}`} className="font-display text-lg">
                    <Link
                      href={courseHref(first.courseSlug, "notes")}
                      className="underline-offset-4 hover:underline"
                    >
                      {first.courseTitle}
                    </Link>
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {group.length} {group.length === 1 ? "note" : "notes"}
                  </p>
                </div>

                <ul className="space-y-3">
                  {group.map((note) => (
                    <NoteRow key={note.id} note={note} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
