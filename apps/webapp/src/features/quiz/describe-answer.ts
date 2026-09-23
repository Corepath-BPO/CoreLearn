import type { QuizAnswer, QuizForLearner } from "@corelearn/contracts";

type Question = QuizForLearner["questions"][number];

/**
 * The answer as it will actually be submitted.
 *
 * An ordering question always has an order on screen, so an untouched one is
 * not blank — it is the arrangement the learner was shown and chose to leave
 * alone. Defaulting it here means "Next" records what they can see rather
 * than nothing, and the review screen stops calling it unanswered.
 */
export function effectiveAnswer(
  question: Question,
  answer: QuizAnswer | undefined,
): QuizAnswer | undefined {
  if (answer) return answer;
  if (question.type !== "ORDERING") return undefined;
  return {
    type: "ORDERING",
    questionId: question.id,
    itemIds: question.items.map((item) => item.id),
  };
}

/**
 * The learner's answer as a short line of text, for the review and results
 * lists.
 *
 * Returns null when nothing has been answered, so the caller decides how an
 * empty answer reads in its own context — "Not answered" on review, "You
 * skipped this" on results.
 */
export function describeAnswer(
  question: Question,
  given: QuizAnswer | undefined,
): string | null {
  const answer = effectiveAnswer(question, given);
  if (!answer) return null;

  switch (answer.type) {
    case "SINGLE": {
      if (question.type !== "SINGLE" || answer.optionId === null) return null;
      const optionId = answer.optionId;
      return question.options.find((option) => option.id === optionId)?.text ?? null;
    }
    case "MULTIPLE": {
      if (question.type !== "MULTIPLE" || answer.optionIds.length === 0) return null;
      const chosen = new Set(answer.optionIds);
      return question.options
        .filter((option) => chosen.has(option.id))
        .map((option) => option.text)
        .join(", ");
    }
    case "TRUE_FALSE":
      return answer.value === null ? null : answer.value ? "True" : "False";
    case "FILL_BLANK":
    case "FREE_TEXT":
      return answer.text.trim().length > 0 ? answer.text.trim() : null;
    case "ORDERING": {
      if (question.type !== "ORDERING" || answer.itemIds.length === 0) return null;
      const byId = new Map(question.items.map((item) => [item.id, item.text]));
      return answer.itemIds.map((id) => byId.get(id) ?? "").join(" → ");
    }
    case "MATCHING": {
      if (question.type !== "MATCHING" || answer.matches.length === 0) return null;
      const byId = new Map(question.pairs.map((pair) => [pair.id, pair]));
      return answer.matches
        .map((match) => {
          const left = byId.get(match.leftId)?.left ?? "";
          const right = byId.get(match.rightId)?.right ?? "";
          return `${left} → ${right}`;
        })
        .join("; ");
    }
  }
}
