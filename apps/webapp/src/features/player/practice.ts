import type { PracticeQuestion, QuizAnswer, QuizForLearner } from "@corelearn/contracts";

/**
 * Marking a practice question, in the browser.
 *
 * A practice question on a lesson page is not recorded anywhere (decision
 * 212), so it is marked here rather than sent to be marked. The rules are the
 * quiz's — the API's `grading.ts` — so a learner who practises an answer on a
 * page and then meets it in a quiz is not told two different things: all or
 * nothing, a blank compared trimmed and case-insensitively, every pair
 * matched, the items in their stored order.
 */
export function isRightAnswer(question: PracticeQuestion, answer: QuizAnswer): boolean {
  if (answer.type !== question.type) return false;

  switch (question.type) {
    case "SINGLE":
      return answer.type === "SINGLE" && answer.optionId === question.correctOptionId;
    case "MULTIPLE":
      return (
        answer.type === "MULTIPLE" && sameSet(answer.optionIds, question.correctOptionIds)
      );
    case "TRUE_FALSE":
      return answer.type === "TRUE_FALSE" && answer.value === question.correctAnswer;
    case "FILL_BLANK": {
      if (answer.type !== "FILL_BLANK") return false;
      const given = answer.text.trim().toLowerCase();
      return (
        given.length > 0 &&
        question.acceptedAnswers.some((value) => value.trim().toLowerCase() === given)
      );
    }
    case "MATCHING": {
      if (answer.type !== "MATCHING" || answer.matches.length !== question.pairs.length) {
        return false;
      }
      const byLeft = new Map(
        answer.matches.map((match) => [match.leftId, match.rightId]),
      );
      return question.pairs.every((pair) => byLeft.get(pair.id) === pair.id);
    }
    case "ORDERING":
      return (
        answer.type === "ORDERING" &&
        answer.itemIds.length === question.items.length &&
        answer.itemIds.every((id, index) => id === question.items[index]?.id)
      );
  }
}

/**
 * The question as the answer inputs expect it: the quiz's learner shape, with
 * the choices shuffled. Seeded by the question, so it is the same arrangement
 * every time the page is opened — and an ordering question does not arrive
 * already in order.
 */
export function learnerCopy(
  question: PracticeQuestion,
): QuizForLearner["questions"][number] {
  const random = seededRandom(question.id);
  const base = {
    id: question.id,
    prompt: question.prompt,
    points: question.points,
  };

  switch (question.type) {
    case "SINGLE":
      return { ...base, type: "SINGLE", options: shuffle(question.options, random) };
    case "MULTIPLE":
      return { ...base, type: "MULTIPLE", options: shuffle(question.options, random) };
    case "TRUE_FALSE":
      return { ...base, type: "TRUE_FALSE" };
    case "FILL_BLANK":
      return { ...base, type: "FILL_BLANK" };
    case "MATCHING":
      return { ...base, type: "MATCHING", pairs: shuffle(question.pairs, random) };
    case "ORDERING":
      return { ...base, type: "ORDERING", items: shuffle(question.items, random) };
  }
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a);
  return a.length === b.length && left.size === b.length && b.every((id) => left.has(id));
}

/** mulberry32 over a hash of the seed, as the quiz's shuffle uses. */
function seededRandom(seed: string): () => number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  let state = hash >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates, on a copy. */
function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap]!, copy[index]!];
  }
  return copy;
}
