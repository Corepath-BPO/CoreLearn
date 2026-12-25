import { describe, expect, it } from "vitest";

import { completionSentence, type CompletionSentenceInput } from "./completion-sentence";

const lesson = (title: string, countsTowardCompletion = true, type = "TEXT") => ({
  title,
  type,
  countsTowardCompletion,
});

function sentence(overrides: Partial<CompletionSentenceInput> = {}): string {
  return completionSentence({
    completionRule: "ALL_UNITS",
    units: [lesson("Welcome"), lesson("Fire exits"), lesson("Final quiz", true, "QUIZ")],
    certificate: false,
    dueInDays: null,
    audience: "author",
    ...overrides,
  });
}

describe("completionSentence", () => {
  it("says every lesson, by count, for today's default", () => {
    expect(sentence()).toBe(
      "Learners finish this course when they complete all 3 lessons.",
    );
  });

  it("speaks to the learner about themselves, and leaves the due period to their date", () => {
    expect(sentence({ audience: "learner", certificate: true, dueInDays: 14 })).toBe(
      "You finish this course when you complete all 3 lessons. You get a certificate when you do.",
    );
  });

  it("adds the certificate and the due period for the author", () => {
    expect(sentence({ certificate: true, dueInDays: 14 })).toBe(
      "Learners finish this course when they complete all 3 lessons. They get a certificate when they do. It's due 2 weeks after someone is assigned it.",
    );
    expect(sentence({ dueInDays: 1 })).toContain("due a day after");
    expect(sentence({ dueInDays: 10 })).toContain("due 10 days after");
  });

  it("names the quizzes to pass, when the rule asks for them", () => {
    expect(sentence({ completionRule: "ALL_UNITS_AND_PASS_QUIZZES" })).toBe(
      "Learners finish this course when they complete all 3 lessons and pass the quiz.",
    );
    expect(
      sentence({
        completionRule: "ALL_UNITS_AND_PASS_QUIZZES",
        units: [lesson("One", true, "QUIZ"), lesson("Two", true, "QUIZ")],
      }),
    ).toContain("complete both lessons and pass both quizzes.");
    // No quiz, nothing to pass.
    expect(
      sentence({ completionRule: "ALL_UNITS_AND_PASS_QUIZZES", units: [lesson("Only")] }),
    ).toBe("Learners finish this course when they complete the lesson.");
  });

  it("names the chosen lessons and says the rest are optional", () => {
    expect(
      sentence({
        completionRule: "CHOSEN_UNITS",
        units: [
          lesson("Welcome"),
          lesson("Further reading", false),
          lesson("Final quiz", true, "QUIZ"),
        ],
      }),
    ).toBe(
      'Learners finish this course when they complete "Welcome" and "Final quiz". The other lesson is optional.',
    );
    expect(
      sentence({
        completionRule: "CHOSEN_UNITS",
        units: [lesson("Welcome"), lesson("A", false), lesson("B", false)],
      }),
    ).toBe(
      'Learners finish this course when they complete "Welcome". The other 2 are optional.',
    );
  });

  it("counts the chosen lessons when there are too many to name", () => {
    const units = [..."ABCDE"]
      .map((title) => lesson(title))
      .concat(lesson("Extra", false));
    expect(sentence({ completionRule: "CHOSEN_UNITS", units })).toBe(
      "Learners finish this course when they complete 5 chosen lessons. The other lesson is optional.",
    );
  });

  it("reads as every lesson when every lesson, or none, is chosen", () => {
    expect(sentence({ completionRule: "CHOSEN_UNITS" })).toBe(sentence());
    const none = [lesson("A", false), lesson("B", false)];
    expect(sentence({ completionRule: "CHOSEN_UNITS", units: none })).toBe(
      "Learners finish this course when they complete both lessons.",
    );
  });

  it("still makes sense before there are any lessons", () => {
    expect(sentence({ units: [] })).toBe(
      "Learners finish this course when they complete every lesson.",
    );
  });
});
