import { SUGGESTED_COURSE_CATEGORIES } from "@corelearn/contracts";

/**
 * Words too common to say two categories are about the same thing: "Soft
 * skills" is not a reason to hide "Technical skills".
 */
const FILLER = new Set([
  "a",
  "an",
  "and",
  "for",
  "in",
  "of",
  "the",
  "to",
  "basics",
  "skills",
  "training",
]);

function wordsOf(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0 && !FILLER.has(word));
}

/**
 * What the category field offers: the organisation's own categories, and
 * the built-in suggestions that are not about something it already has a
 * name for. An organisation with "Safety" was offered "Health and safety"
 * beside it, which is how a catalogue ends up with both. Sorted, with the
 * organisation's own spelling winning over a suggestion's.
 */
export function categoryOptions(known: readonly string[]): string[] {
  const own = [...new Set(known.map((name) => name.trim()).filter(Boolean))];
  const taken = new Set(own.flatMap(wordsOf));
  const suggestions = SUGGESTED_COURSE_CATEGORIES.filter(
    (name) => !wordsOf(name).some((word) => taken.has(word)),
  );
  return [...own, ...suggestions].sort((a, b) => a.localeCompare(b));
}
