"use client";

import { categoryOptions } from "@/features/admin/builder/category-options";
import { SuggestionField } from "@/features/admin/builder/suggestion-field";

/**
 * A course's category: one of the organisation's own, a suggestion, or
 * something new.
 *
 * Free text with suggestions rather than a fixed list, because a new
 * organisation has no categories yet — a select built from the ones in use
 * offered nothing at all, and with nothing to choose there was no first
 * course.
 */
export function CategoryField({
  id,
  value,
  known,
  required = false,
  onChange,
}: {
  id: string;
  value: string;
  /** Categories this organisation already uses. */
  known: readonly string[];
  required?: boolean;
  onChange: (next: string) => void;
}) {
  return (
    <SuggestionField
      id={id}
      value={value}
      options={categoryOptions(known)}
      required={required}
      onChange={onChange}
    />
  );
}
