"use client";

import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { PencilSimple } from "@phosphor-icons/react/dist/ssr";

import { cn } from "@corelearn/ui/lib/utils";
import { ICON_WEIGHT } from "@corelearn/ui/lib/icon";

export type InlineEditableTextProps = {
  value: string;
  onValueChange: (value: string) => void;
  /** Describes what is being edited, e.g. "Course title". */
  label: string;
  placeholder?: string;
  /** Matches the surrounding heading so editing does not shift the layout. */
  textClassName?: string;
  className?: string;
  /**
   * For starting an edit from somewhere else — a "Rename" menu item — rather
   * than only by clicking the text.
   */
  handle?: Ref<InlineEditableTextHandle>;
};

export type InlineEditableTextHandle = {
  /** Turns the text into its input, focused, with the current value selected. */
  edit: () => void;
};

/**
 * Click-to-edit text, used for the course title in the builder.
 *
 * It is a real button until you edit it, so it is reachable by keyboard and
 * announced as an editable field rather than as decorative text. Enter commits,
 * Escape reverts — the two things everyone tries.
 */
export function InlineEditableText({
  value,
  onValueChange,
  label,
  placeholder = "Untitled",
  textClassName,
  className,
  handle,
}: InlineEditableTextProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(handle, () => ({
    edit: () => {
      setDraft(value);
      setEditing(true);
    },
  }));

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  function commit() {
    const next = draft.trim();
    if (next && next !== value) onValueChange(next);
    else setDraft(value);
    setEditing(false);
  }

  function cancel() {
    setDraft(value);
    setEditing(false);
  }

  if (editing) {
    return (
      <input
        ref={inputRef}
        aria-label={label}
        value={draft}
        placeholder={placeholder}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            commit();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            cancel();
          }
        }}
        className={cn(
          "w-full rounded-control border border-input bg-card px-2 py-1 outline-none",
          textClassName,
          className,
        )}
      />
    );
  }

  return (
    <button
      type="button"
      onClick={() => {
        setDraft(value);
        setEditing(true);
      }}
      aria-label={`${label}: ${value || placeholder}. Click to edit.`}
      className={cn(
        "group inline-flex max-w-full items-center gap-2 rounded-control border border-transparent px-2 py-1 text-left transition-colors duration-150 hover:border-border hover:bg-muted",
        className,
      )}
    >
      <span className={cn("truncate", textClassName, !value && "text-muted-foreground")}>
        {value || placeholder}
      </span>
      <PencilSimple
        size={16}
        weight={ICON_WEIGHT}
        aria-hidden
        className="shrink-0 text-muted-foreground opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
      />
    </button>
  );
}
