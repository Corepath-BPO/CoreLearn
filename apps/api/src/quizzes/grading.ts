import {
  QuizForLearnerSchema,
  type Question,
  type QuestionResult,
  type Quiz,
  type QuizAnswer,
  type QuizForLearner,
} from "@corelearn/contracts";

/**
 * Marking, as pure functions.
 *
 * Nothing here touches the database, which is the point: marking is the part
 * that has to be right, and it can be exercised exhaustively — every question
 * type, every way of getting it wrong — without a fixture in sight.
 *
 * Two rules run through all of it. An unanswered question is wrong rather than
 * absent, because a quiz where skipping is free is not a quiz. And marking is
 * all-or-nothing per question: `pointsAwarded` is the question's points or
 * zero. Part marks for a multiple-choice answer that got two of three right
 * sound generous and are impossible to explain to the person who got two of
 * three wrong.
 */

export function gradeAnswer(
  question: Question,
  answer: QuizAnswer | undefined,
): QuestionResult {
  const miss: QuestionResult = {
    questionId: question.id,
    correct: false,
    pointsAwarded: 0,
    explanation: question.explanation,
    needsMarking: false,
    markerComment: null,
  };

  const hit: QuestionResult = { ...miss, correct: true, pointsAwarded: question.points };

  /*
   * A written answer is the one kind nobody can mark automatically. It waits
   * for a person — unless it is blank, which needs no reading and is a miss
   * like any other.
   */
  if (question.type === "FREE_TEXT") {
    const written =
      answer?.type === "FREE_TEXT" && answer.text.trim().length > 0 ? answer.text : null;

    return written === null
      ? miss
      : { ...miss, needsMarking: true, explanation: null };
  }

  // Covers both "no answer at all" and "an answer of the wrong shape",
  // which a broken or probing client can both produce.
  if (answer?.type !== question.type) return miss;

  switch (question.type) {
    case "SINGLE":
      return answer.type === "SINGLE" && answer.optionId === question.correctOptionId
        ? hit
        : miss;

    case "MULTIPLE": {
      if (answer.type !== "MULTIPLE") return miss;
      // Set equality: every right option and no wrong ones. Selecting all of
      // them must not count as knowing the answer.
      return sameSet(answer.optionIds, question.correctOptionIds) ? hit : miss;
    }

    case "TRUE_FALSE":
      return answer.type === "TRUE_FALSE" && answer.value === question.correctAnswer
        ? hit
        : miss;

    case "FILL_BLANK": {
      if (answer.type !== "FILL_BLANK") return miss;
      // Compared case-insensitively and trimmed, as the contract says. Somebody
      // who typed the right word with a trailing space knew the answer.
      const given = answer.text.trim().toLowerCase();
      const accepted = question.acceptedAnswers.map((value) =>
        value.trim().toLowerCase(),
      );
      return given.length > 0 && accepted.includes(given) ? hit : miss;
    }

    case "MATCHING": {
      if (answer.type !== "MATCHING") return miss;
      /*
       * Each pair's id identifies both of its halves, so a match is right when
       * the two ids agree. Every pair has to be matched — a partially
       * completed matching question is not a correct one.
       */
      if (answer.matches.length !== question.pairs.length) return miss;

      const byLeft = new Map(answer.matches.map((m) => [m.leftId, m.rightId]));
      const allRight = question.pairs.every((pair) => byLeft.get(pair.id) === pair.id);
      return allRight ? hit : miss;
    }

    case "ORDERING": {
      if (answer.type !== "ORDERING") return miss;
      // Items are stored in the correct order, so the answer is right when it
      // is that order exactly.
      const correct = question.items.map((item) => item.id);
      return sameSequence(answer.itemIds, correct) ? hit : miss;
    }
  }
}

export type AttemptScore = {
  results: QuestionResult[];
  /** Percentage. While anything awaits marking, this covers only what was marked. */
  score: number;
  passed: boolean;
  awaitingMarking: boolean;
};

/**
 * Marks a whole attempt.
 *
 * The score while a written answer is outstanding is deliberately not the
 * final score out of the full total — it is the marked part out of the points
 * those questions were worth, as the contract describes. Showing 40% because
 * half the paper has not been read yet would tell a learner they failed
 * something nobody has looked at.
 */
export function scoreAttempt(
  questions: Question[],
  answers: QuizAnswer[],
  passMark: number,
): AttemptScore {
  const byQuestion = new Map(answers.map((answer) => [answer.questionId, answer]));

  const results = questions.map((question) =>
    gradeAnswer(question, byQuestion.get(question.id)),
  );

  const awaitingMarking = results.some((result) => result.needsMarking);

  const counted = questions.filter((_question, index) => !results[index]!.needsMarking);
  const available = counted.reduce((sum, question) => sum + question.points, 0);
  const earned = results.reduce((sum, result) => sum + result.pointsAwarded, 0);

  const score = available === 0 ? 0 : Math.round((earned / available) * 100);

  return {
    results,
    score,
    /*
     * An attempt with something still to mark has not passed yet, whatever
     * the marked part says. Telling somebody they passed and then taking it
     * back when the written answer is read would be worse than waiting.
     */
    passed: !awaitingMarking && score >= passMark,
    awaitingMarking,
  };
}

/**
 * The learner's copy: no answer key, and nothing in the order it is stored in.
 *
 * Stripping the key is the obvious half. The less obvious half is the order —
 * an ORDERING question's items are held in the correct sequence, so sending
 * them as stored hands over the answer to anyone who opens the network tab.
 * The same goes for a MATCHING question's right-hand column.
 *
 * The shuffle is seeded by the learner and the quiz rather than random, so a
 * page that refetches does not rearrange itself underneath somebody halfway
 * through dragging.
 */
export function forLearner(quiz: Quiz, seed: string): QuizForLearner {
  const random = seededRandom(seed);

  const questions = quiz.questions.map((question) => {
    const base = {
      id: question.id,
      prompt: question.prompt,
      points: question.points,
      type: question.type,
    };

    switch (question.type) {
      case "SINGLE":
        return { ...base, options: shuffle(question.options, random) };
      case "MULTIPLE":
        return { ...base, options: shuffle(question.options, random) };
      case "TRUE_FALSE":
        return base;
      case "FILL_BLANK":
        return base;
      case "MATCHING":
        // Left column keeps its order; the right column is what gets dragged,
        // and its stored order is the answer.
        return {
          ...base,
          pairs: shuffle(question.pairs, random).map((pair) => ({
            id: pair.id,
            left: pair.left,
            right: pair.right,
          })),
        };
      case "ORDERING":
        return { ...base, items: shuffle(question.items, random) };
      case "FREE_TEXT":
        // Nothing but the prompt. `sampleAnswer` is what the author said a
        // good answer looks like, and it is for the marker's eyes.
        return base;
    }
  });

  const ordered = quiz.shuffleQuestions ? shuffle(questions, random) : questions;

  return QuizForLearnerSchema.parse({
    id: quiz.id,
    unitId: quiz.unitId,
    title: quiz.title,
    passMark: quiz.passMark,
    timeLimitSeconds: quiz.timeLimitSeconds,
    attemptsAllowed: quiz.attemptsAllowed,
    shuffleQuestions: quiz.shuffleQuestions,
    feedbackMode: quiz.feedbackMode,
    questionCount: quiz.questions.length,
    totalPoints: quiz.questions.reduce((sum, question) => sum + question.points, 0),
    questions: ordered,
  });
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const left = new Set(a);
  // Guards against a client sending the same option twice to pad the length.
  if (left.size !== b.length) return false;
  return b.every((value) => left.has(value));
}

function sameSequence(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/**
 * A small deterministic generator — mulberry32 over a hash of the seed.
 *
 * Not for anything that needs to be unguessable. Its whole job is that the
 * same learner opening the same quiz twice sees the same arrangement, so
 * `Math.random` is not merely overkill but actively wrong here.
 */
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
