"use client";

import { Input } from "@corelearn/ui/components/input";

/**
 * A text box that suggests values without insisting on them: a course's
 * category, stage or level.
 *
 * The browser's own suggestion list keeps it a plain text box for a keyboard
 * and a screen reader.
 */
export function SuggestionField({
  id,
  value,
  options,
  placeholder = "Choose or type one",
  onChange,
}: {
  id: string;
  value: string;
  /** What to suggest, in the order to suggest it. */
  options: readonly string[];
  placeholder?: string;
  onChange: (next: string) => void;
}) {
  const listId = `${id}-suggestions`;

  return (
    <>
      <Input
        id={id}
        list={listId}
        value={value}
        autoComplete="off"
        placeholder={placeholder}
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
