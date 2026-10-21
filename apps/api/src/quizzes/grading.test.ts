import { describe, expect, it } from "vitest";
import { type Question, type Quiz, type QuizAnswer } from "@corelearn/contracts";

import { forLearner, gradeAnswer, scoreAttempt } from "./grading.js";

/**
 * Marking, exhaustively.
 *
 * Every question type, answered right, answered wrong, and not answered at
 * all. These run against pure functions with no database, which is why they
 * can afford to cover the awkward cases — selecting every option, matching
 * half the pairs, sending an answer of the wrong type — that a fixture-based
 * test would never get round to.
 */

const id = (value: string) => value as Question["id"];

const single: Question = {
  id: id("q1"),
  type: "SINGLE",
  prompt: "Which one?",
  explanation: "Because A.",
  points: 10,
  options: [
    { id: id("a"), text: "A" },
    { id: id("b"), text: "B" },
  ],
  correctOptionId: id("a"),
};

const multiple: Question = {
  id: id("q2"),
  type: "MULTIPLE",
  prompt: "Which ones?",
  explanation: null,
  points: 10,
  options: [
    { id: id("a"), text: "A" },
    { id: id("b"), text: "B" },
    { id: id("c"), text: "C" },
  ],
  correctOptionIds: [id("a"), id("b")],
};

const trueFalse: Question = {
  id: id("q3"),
  type: "TRUE_FALSE",
  prompt: "Is it?",
  explanation: null,
  points: 5,
  correctAnswer: true,
};

const fillBlank: Question = {
  id: id("q4"),
  type: "FILL_BLANK",
  prompt: "Name it.",
  explanation: null,
  points: 5,
  acceptedAnswers: ["hazard", "a hazard"],
};

const matching: Question = {
  id: id("q5"),
  type: "MATCHING",
  prompt: "Pair them.",
  explanation: null,
  points: 20,
  pairs: [
    { id: id("p1"), left: "One", right: "Uno" },
    { id: id("p2"), left: "Two", right: "Dos" },
  ],
};

const ordering: Question = {
  id: id("q6"),
  type: "ORDERING",
  prompt: "Put them in order.",
  explanation: null,
  points: 15,
  items: [
    { id: id("i1"), text: "First" },
    { id: id("i2"), text: "Second" },
    { id: id("i3"), text: "Third" },
  ],
};

const freeText: Question = {
  id: id("q7"),
  type: "FREE_TEXT",
  prompt: "Explain.",
  explanation: null,
  points: 25,
  sampleAnswer: "Something sensible.",
};

describe("a single-choice question", () => {
  it("awards the points for the right option", () => {
    const result = gradeAnswer(single, {
      type: "SINGLE",
      questionId: single.id,
      optionId: id("a"),
    });

    expect(result.correct).toBe(true);
    expect(result.pointsAwarded).toBe(10);
  });

  it("gives nothing for the wrong one", () => {
    const result = gradeAnswer(single, {
      type: "SINGLE",
      questionId: single.id,
      optionId: id("b"),
    });

    expect(result.correct).toBe(false);
    expect(result.pointsAwarded).toBe(0);
  });

  it("counts an unanswered question as wrong, not as absent", () => {
    // A quiz where skipping is free is not a quiz.
    expect(gradeAnswer(single, undefined).correct).toBe(false);
  });

  it("counts a null selection as wrong", () => {
    const result = gradeAnswer(single, {
      type: "SINGLE",
      questionId: single.id,
      optionId: null,
    });
    expect(result.correct).toBe(false);
  });

  it("carries the explanation, so the results screen can show it", () => {
    expect(gradeAnswer(single, undefined).explanation).toBe("Because A.");
  });
});

describe("a multiple-choice question", () => {
  it("wants every right option and no wrong ones", () => {
    const result = gradeAnswer(multiple, {
      type: "MULTIPLE",
      questionId: multiple.id,
      optionIds: [id("a"), id("b")],
    });
    expect(result.correct).toBe(true);
  });

  it("does not care what order they were picked in", () => {
    const result = gradeAnswer(multiple, {
      type: "MULTIPLE",
      questionId: multiple.id,
      optionIds: [id("b"), id("a")],
    });
    expect(result.correct).toBe(true);
  });

  it("refuses a partial answer", () => {
    const result = gradeAnswer(multiple, {
      type: "MULTIPLE",
      questionId: multiple.id,
      optionIds: [id("a")],
    });
    expect(result.correct).toBe(false);
  });

  it("refuses selecting everything", () => {
    // The obvious cheat, and the reason this is set equality rather than
    // "contains all the right ones".
    const result = gradeAnswer(multiple, {
      type: "MULTIPLE",
      questionId: multiple.id,
      optionIds: [id("a"), id("b"), id("c")],
    });
    expect(result.correct).toBe(false);
  });

  it("refuses the same option sent twice to make up the count", () => {
    // Without the duplicate check, ["a","a"] has the right length and every
    // member is a right answer.
    const result = gradeAnswer(multiple, {
      type: "MULTIPLE",
      questionId: multiple.id,
      optionIds: [id("a"), id("a")],
    });
    expect(result.correct).toBe(false);
  });
});

describe("a true/false question", () => {
  it("marks the right value", () => {
    expect(
      gradeAnswer(trueFalse, {
        type: "TRUE_FALSE",
        questionId: trueFalse.id,
        value: true,
      }).correct,
    ).toBe(true);
  });

  it("marks the wrong value", () => {
    expect(
      gradeAnswer(trueFalse, {
        type: "TRUE_FALSE",
        questionId: trueFalse.id,
        value: false,
      }).correct,
    ).toBe(false);
  });

  it("treats no answer as wrong rather than as false", () => {
    expect(
      gradeAnswer(trueFalse, {
        type: "TRUE_FALSE",
        questionId: trueFalse.id,
        value: null,
      }).correct,
    ).toBe(false);
  });
});

describe("a fill-in-the-blank question", () => {
  it.each([
    ["exactly", "hazard"],
    ["in a different case", "HAZARD"],
    ["with surrounding space", "  hazard  "],
    ["using the other accepted wording", "a hazard"],
  ])("accepts an answer given %s", (_label, text) => {
    expect(
      gradeAnswer(fillBlank, { type: "FILL_BLANK", questionId: fillBlank.id, text })
        .correct,
    ).toBe(true);
  });

  it("refuses a different word", () => {
    expect(
      gradeAnswer(fillBlank, {
        type: "FILL_BLANK",
        questionId: fillBlank.id,
        text: "danger",
      }).correct,
    ).toBe(false);
  });

  it("refuses an empty answer", () => {
    expect(
      gradeAnswer(fillBlank, {
        type: "FILL_BLANK",
        questionId: fillBlank.id,
        text: "   ",
      }).correct,
    ).toBe(false);
  });
});

describe("a matching question", () => {
  it("wants every pair matched correctly", () => {
    const result = gradeAnswer(matching, {
      type: "MATCHING",
      questionId: matching.id,
      matches: [
        { leftId: id("p1"), rightId: id("p1") },
        { leftId: id("p2"), rightId: id("p2") },
      ],
    });
    expect(result.correct).toBe(true);
    expect(result.pointsAwarded).toBe(20);
  });

  it("refuses a half-finished answer", () => {
    const result = gradeAnswer(matching, {
      type: "MATCHING",
      questionId: matching.id,
      matches: [{ leftId: id("p1"), rightId: id("p1") }],
    });
    expect(result.correct).toBe(false);
  });

  it("refuses crossed pairs", () => {
    const result = gradeAnswer(matching, {
      type: "MATCHING",
      questionId: matching.id,
      matches: [
        { leftId: id("p1"), rightId: id("p2") },
        { leftId: id("p2"), rightId: id("p1") },
      ],
    });
    expect(result.correct).toBe(false);
  });
});

describe("an ordering question", () => {
  it("wants the stored order exactly", () => {
    const result = gradeAnswer(ordering, {
      type: "ORDERING",
      questionId: ordering.id,
      itemIds: [id("i1"), id("i2"), id("i3")],
    });
    expect(result.correct).toBe(true);
  });

  it("refuses two items swapped", () => {
    const result = gradeAnswer(ordering, {
      type: "ORDERING",
      questionId: ordering.id,
      itemIds: [id("i2"), id("i1"), id("i3")],
    });
    expect(result.correct).toBe(false);
  });

  it("refuses a short answer", () => {
    const result = gradeAnswer(ordering, {
      type: "ORDERING",
      questionId: ordering.id,
      itemIds: [id("i1"), id("i2")],
    });
    expect(result.correct).toBe(false);
  });
});

describe("a written answer", () => {
  it("waits for a person when something was written", () => {
    const result = gradeAnswer(freeText, {
      type: "FREE_TEXT",
      questionId: freeText.id,
      text: "Because of the thing.",
    });

    expect(result.needsMarking).toBe(true);
    expect(result.correct).toBe(false);
    expect(result.pointsAwarded).toBe(0);
  });

  it("does not reveal the sample answer in the explanation", () => {
    // Learners never see what the author called a good answer.
    const result = gradeAnswer(freeText, {
      type: "FREE_TEXT",
      questionId: freeText.id,
      text: "An attempt.",
    });
    expect(result.explanation).toBeNull();
  });

  it("is an ordinary miss when it is blank", () => {
    // Nothing to read, so nothing to wait for.
    const result = gradeAnswer(freeText, {
      type: "FREE_TEXT",
      questionId: freeText.id,
      text: "   ",
    });

    expect(result.needsMarking).toBe(false);
    expect(result.correct).toBe(false);
  });

  it("is a miss when it was skipped entirely", () => {
    expect(gradeAnswer(freeText, undefined).needsMarking).toBe(false);
  });
});

describe("an answer of the wrong shape", () => {
  it("is a miss rather than a crash", () => {
    // A client sending a TRUE_FALSE answer to a SINGLE question is either
    // broken or probing. Neither deserves an exception.
    const mismatched = {
      type: "TRUE_FALSE",
      questionId: single.id,
      value: true,
    } as QuizAnswer;

    expect(gradeAnswer(single, mismatched).correct).toBe(false);
  });
});

describe("scoring a whole attempt", () => {
  const questions = [single, multiple, trueFalse];

  it("is a percentage of the points available", () => {
    const answers: QuizAnswer[] = [
      { type: "SINGLE", questionId: single.id, optionId: id("a") },
      { type: "MULTIPLE", questionId: multiple.id, optionIds: [id("a"), id("b")] },
      { type: "TRUE_FALSE", questionId: trueFalse.id, value: false },
    ];

    // 20 of 25 points.
    const outcome = scoreAttempt(questions, answers, 70);
    expect(outcome.score).toBe(80);
    expect(outcome.passed).toBe(true);
  });

  it("fails below the pass mark", () => {
    const answers: QuizAnswer[] = [
      { type: "SINGLE", questionId: single.id, optionId: id("b") },
      { type: "MULTIPLE", questionId: multiple.id, optionIds: [id("c")] },
      { type: "TRUE_FALSE", questionId: trueFalse.id, value: true },
    ];

    const outcome = scoreAttempt(questions, answers, 70);
    expect(outcome.score).toBe(20);
    expect(outcome.passed).toBe(false);
  });

  it("scores an empty attempt as zero rather than dividing by nothing", () => {
    const outcome = scoreAttempt(questions, [], 50);
    expect(outcome.score).toBe(0);
    expect(outcome.passed).toBe(false);
  });

  it("scores only the marked part while a written answer waits", () => {
    const withWritten = [...questions, freeText];
    const answers: QuizAnswer[] = [
      { type: "SINGLE", questionId: single.id, optionId: id("a") },
      { type: "MULTIPLE", questionId: multiple.id, optionIds: [id("a"), id("b")] },
      { type: "TRUE_FALSE", questionId: trueFalse.id, value: true },
      { type: "FREE_TEXT", questionId: freeText.id, text: "An answer." },
    ];

    const outcome = scoreAttempt(withWritten, answers, 70);

    // 25 of the 25 automatically marked points — not 25 of 50, which would
    // tell a learner they had failed something nobody has read.
    expect(outcome.awaitingMarking).toBe(true);
    expect(outcome.score).toBe(100);
  });

  it("does not pass an attempt with something still to mark", () => {
    const withWritten = [...questions, freeText];
    const answers: QuizAnswer[] = [
      { type: "SINGLE", questionId: single.id, optionId: id("a") },
      { type: "MULTIPLE", questionId: multiple.id, optionIds: [id("a"), id("b")] },
      { type: "TRUE_FALSE", questionId: trueFalse.id, value: true },
      { type: "FREE_TEXT", questionId: freeText.id, text: "An answer." },
    ];

    // Passing and then un-passing when the written answer is read would be
    // worse than waiting.
    expect(scoreAttempt(withWritten, answers, 70).passed).toBe(false);
  });
});

describe("the learner's copy of a quiz", () => {
  const quiz: Quiz = {
    id: id("quiz1"),
    unitId: id("unit1"),
    title: "Check what you remember",
    passMark: 70,
    timeLimitSeconds: null,
    attemptsAllowed: null,
    shuffleQuestions: false,
    feedbackMode: "AFTER_SUBMIT",
    questions: [single, multiple, trueFalse, fillBlank, matching, ordering, freeText],
  };

  const learnerCopy = forLearner(quiz, "usr_1:quiz1");

  it("carries no answer key anywhere in it", () => {
    // The blunt version of the test, because the subtle version is the one
    // that misses a field somebody adds later.
    const serialised = JSON.stringify(learnerCopy);

    expect(serialised).not.toContain("correctOptionId");
    expect(serialised).not.toContain("correctOptionIds");
    expect(serialised).not.toContain("correctAnswer");
    expect(serialised).not.toContain("acceptedAnswers");
    expect(serialised).not.toContain("sampleAnswer");
    expect(serialised).not.toContain("Something sensible");
  });

  it("carries no explanations either, which would give answers away", () => {
    expect(JSON.stringify(learnerCopy)).not.toContain("Because A.");
  });

  it("reports how many questions and how many points are going", () => {
    expect(learnerCopy.questionCount).toBe(7);
    expect(learnerCopy.totalPoints).toBe(90);
  });

  it("does not send an ordering question in its answer order", () => {
    /*
     * The subtle leak: items are stored in the correct sequence, so sending
     * them as stored hands the answer to anyone who opens the network tab.
     * Tried across many seeds because one shuffle can legitimately land back
     * on the original order.
     */
    const stored = ordering.items.map((item) => item.id);

    const everMoved = Array.from({ length: 40 }, (_, index) => {
      const copy = forLearner(quiz, `learner-${String(index)}`);
      const shown = copy.questions.find((question) => question.id === ordering.id);
      const shape = shown as { items?: { id: string }[] } | undefined;
      return (
        JSON.stringify(shape?.items?.map((item) => item.id)) !== JSON.stringify(stored)
      );
    }).some(Boolean);

    expect(everMoved).toBe(true);
  });

  it("keeps every item, however it shuffled them", () => {
    const shown = learnerCopy.questions.find((question) => question.id === ordering.id);
    const shape = shown as { items?: { id: string }[] } | undefined;

    expect(shape?.items?.map((item) => item.id).sort()).toEqual(
      ordering.items.map((item) => item.id).sort(),
    );
  });

  it("arranges a quiz the same way for the same learner twice", () => {
    // A page that refetches must not rearrange itself underneath somebody
    // halfway through dragging an item.
    const first = forLearner(quiz, "usr_7:quiz1");
    const second = forLearner(quiz, "usr_7:quiz1");
    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it("arranges it differently for different learners", () => {
    const a = forLearner(quiz, "usr_1:quiz1");
    const b = forLearner(quiz, "usr_2:quiz1");
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });
});
