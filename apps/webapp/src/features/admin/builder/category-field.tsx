"use client";

import { SUGGESTED_COURSE_CATEGORIES } from "@corelearn/contracts";

import { Input } from "@corelearn/ui/components/input";

/**
 * A course's category: one of the organisation's own, a suggestion, or
 * something new.
 *
 * Free text with suggestions rather than a fixed list, because a new
 * organisation has no categories yet — a select built from the ones in use
 * offered nothing at all, and with nothing to choose there was no first
 * course. The browser's own suggestion list keeps it a plain text box for a
 * keyboard and a screen reader.
 */
export function CategoryField({
  id,
  value,
  known,
  onChange,
}: {
  id: string;
  value: string;
  /** Categories this organisation already uses. */
  known: readonly string[];
  onChange: (next: string) => void;
}) {
  const listId = `${id}-suggestions`;
  const options = [...new Set([...known, ...SUGGESTED_COURSE_CATEGORIES])].sort((a, b) =>
    a.localeCompare(b),
  );

  return (
    <>
      <Input
        id={id}
        list={listId}
        value={value}
        autoComplete="off"
        placeholder="Choose or type one"
        className="mt-2"
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      <datalist id={listId}>
        {options.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
    </>
  );
}
