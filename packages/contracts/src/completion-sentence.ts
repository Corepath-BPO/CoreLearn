import type { CompletionRule } from "./enums";
import { countedUnits } from "./rollup";

/**
 * "How it's completed", in plain words, for the builder and for the learner's
 * course home (COR-5). One function, so the two say the same thing about the
 * same course and neither has to explain a rule's name. DECISIONS 302.
 *
 * The author reads it about their learners and the learner about themselves;
 * the words are otherwise the same. Only the author is told the due period:
 * a learner has a real date, which their course home shows instead.
 */

export type CompletionSentenceUnit = {
  title: string;
  /** The unit's type; a quiz is what "pass the quizzes" counts. */
  type: string;
  countsTowardCompletion: boolean;
};

export type CompletionSentenceInput = {
  completionRule: CompletionRule;
  /** The lessons learners see, in outline order. */
  units: readonly CompletionSentenceUnit[];
  /** Whether finishing awards a certificate. */
  certificate: boolean;
  dueInDays: number | null;
  audience: "author" | "learner";
};

/** Above this many, chosen lessons are counted rather than named. */
const NAMED_LESSONS_LIMIT = 4;

export function completionSentence(input: CompletionSentenceInput): string {
  const author = input.audience === "author";
  const who = author ? "Learners finish" : "You finish";
  const they = author ? "they" : "you";

  const sentences = [`${who} this course when ${they} ${whatToDo(input)}.`];

  const optional = optionalCount(input);
  if (optional > 0) {
    sentences.push(
      optional === 1
        ? "The other lesson is optional."
        : `The other ${String(optional)} are optional.`,
    );
  }

  if (input.certificate) {
    sentences.push(
      author
        ? "They get a certificate when they do."
        : "You get a certificate when you do.",
    );
  }

  if (author && input.dueInDays !== null) {
    sentences.push(`It's due ${days(input.dueInDays)} after someone is assigned it.`);
  }

  return sentences.join(" ");
}

function whatToDo(input: CompletionSentenceInput): string {
  const { units } = input;
  if (units.length === 0) return "complete every lesson";

  if (input.completionRule === "CHOSEN_UNITS" && optionalCount(input) > 0) {
    const chosen = countedUnits(units, "CHOSEN_UNITS");
    if (chosen.length === 1) return `complete "${chosen[0]!.title}"`;
    if (chosen.length <= NAMED_LESSONS_LIMIT) {
      return `complete ${listOf(chosen.map((unit) => `"${unit.title}"`))}`;
    }
    return `complete ${String(chosen.length)} chosen lessons`;
  }

  const lessons = every(units.length, "the lesson", "lessons");

  if (input.completionRule === "ALL_UNITS_AND_PASS_QUIZZES") {
    const quizzes = units.filter((unit) => unit.type === "QUIZ").length;
    if (quizzes === 1) return `complete ${lessons} and pass the quiz`;
    if (quizzes > 1)
      return `complete ${lessons} and pass ${every(quizzes, "", "quizzes")}`;
  }

  return `complete ${lessons}`;
}

/** Lessons left out of a chosen-lessons course; none under the other rules. */
function optionalCount(input: CompletionSentenceInput): number {
  if (input.completionRule !== "CHOSEN_UNITS") return 0;
  return input.units.length - countedUnits(input.units, "CHOSEN_UNITS").length;
}

/** "the lesson", "both lessons", "all 6 lessons". */
function every(count: number, one: string, plural: string): string {
  if (count === 1) return one;
  if (count === 2) return `both ${plural}`;
  return `all ${String(count)} ${plural}`;
}

function listOf(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]!}`;
}

function days(count: number): string {
  if (count % 7 === 0) {
    const weeks = count / 7;
    return weeks === 1 ? "a week" : `${String(weeks)} weeks`;
  }
  return count === 1 ? "a day" : `${String(count)} days`;
}
