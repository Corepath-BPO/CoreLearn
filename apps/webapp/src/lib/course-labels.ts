import { SUGGESTED_COURSE_LEVELS, SUGGESTED_COURSE_STAGES } from "@corelearn/contracts";

/**
 * A course's stage and level: what the fields suggest, and the order they
 * sort in, in the admin's list and the catalogue's Level filter alike.
 * DECISIONS 272, 277.
 *
 * Both are free text, but the suggested ones have an order that is not the
 * alphabet's — "Entry" comes before "First 30 Days", "Beginner" before
 * "Advanced" — so they sort in the order they are suggested, and an
 * organisation's own come after them, alphabetically. Matched without case,
 * so "entry" typed by hand still sorts first.
 */

function journeyOrder(suggested: readonly string[]): (a: string, b: string) => number {
  const rank = new Map(suggested.map((name, index) => [name.toLowerCase(), index]));
  return (a, b) => {
    const rankA = rank.get(a.toLowerCase()) ?? suggested.length;
    const rankB = rank.get(b.toLowerCase()) ?? suggested.length;
    return rankA - rankB || a.localeCompare(b);
  };
}

export const compareStages = journeyOrder(SUGGESTED_COURSE_STAGES);
export const compareLevels = journeyOrder(SUGGESTED_COURSE_LEVELS);

/** The organisation's own, with the suggestions it has not already used. */
function withSuggestions(
  known: readonly string[],
  suggested: readonly string[],
  compare: (a: string, b: string) => number,
): string[] {
  const own = [...new Set(known.map((name) => name.trim()).filter(Boolean))];
  const taken = new Set(own.map((name) => name.toLowerCase()));
  const extra = suggested.filter((name) => !taken.has(name.toLowerCase()));
  return [...own, ...extra].sort(compare);
}

export function stageOptions(known: readonly string[]): string[] {
  return withSuggestions(known, SUGGESTED_COURSE_STAGES, compareStages);
}

export function levelOptions(known: readonly string[]): string[] {
  return withSuggestions(known, SUGGESTED_COURSE_LEVELS, compareLevels);
}

/** What a stage or level box holds, as the API takes it: blank is none. */
export function labelOrNull(value: string): string | null {
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}
