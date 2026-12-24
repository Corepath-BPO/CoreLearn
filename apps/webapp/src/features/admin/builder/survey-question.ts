import type { SurveyQuestion, SurveyQuestionType } from "@corelearn/contracts";

import { newId } from "@/features/admin/builder/block-id";

/**
 * What a rating's two ends suggest while they are empty. Suggestions, not
 * words that are stored: a scale added and left alone used to go out as
 * "Not at all … Very much" whatever was asked. Left empty, learners see the
 * numbers alone. DECISIONS 289.
 */
export const RATING_END_HINTS = {
  low: "Optional, such as “Not at all”",
  high: "Optional, such as “Very much”",
} as const;

/** A survey question of a type, as it is first added: nothing written yet. */
export function newSurveyQuestion(type: SurveyQuestionType): SurveyQuestion {
  const base = { id: newId(), prompt: "", required: true };
  switch (type) {
    case "SINGLE":
    case "MULTIPLE":
      return {
        ...base,
        type,
        options: [
          { id: newId(), text: "" },
          { id: newId(), text: "" },
        ],
      };
    case "RATING":
      return { ...base, type, lowLabel: "", highLabel: "" };
    case "TEXT":
      return { ...base, type };
  }
}

/** A bar's label in the results: the number, with the words for it if any. */
export function ratingRowLabel(
  value: number,
  ends: { lowLabel: string; highLabel: string },
): string {
  const words = value === 1 ? ends.lowLabel : value === 5 ? ends.highLabel : "";
  return words.trim() === "" ? String(value) : `${String(value)} — ${words}`;
}
