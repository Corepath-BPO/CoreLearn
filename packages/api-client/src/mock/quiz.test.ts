// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { QuizAnswer } from "@corelearn/contracts";

import { MockConfigStore, type Persona } from "./config";
import { MockApiClient } from "./mock-client";
import { buildSeed } from "./seed";

/**
 * The grading rules a learner can actually run into.
 *
 * These are behaviours rather than shapes — the schema tests in seed.test.ts
 * cover shapes — and each one here started as something that was wrong on
 * screen: an ordering question that arrived already answered, a quiz the
 * arithmetic made impossible to pass, and a resubmission that vanished.
 */

function client(persona: Persona = "LEARNER") {
  return new MockApiClient(
    new MockConfigStore({
      persona,
      latency: "fast",
      failNextRequest: false,
      emptyMode: false,
    }),
  );
}

const store = buildSeed();

/**
 * Whether the learner persona is on the course a quiz belongs to. A quiz is
 * taken by the people on its course (COR-27 S-03), so a test that sits one
 * picks one of theirs.
 */
function courseOf(quiz: { unitId: string }): string {
  const courseId = store.sections.find((section) =>
    section.units.some((unit) => unit.id === quiz.unitId),
  )?.courseId;
  if (!courseId) throw new Error(`No course holds quiz unit ${quiz.unitId}.`);
  return courseId;
}

function onLearnersCourse(quiz: { unitId: string }): boolean {
  const learnerId = store.personaUserIds.LEARNER;
  const courseId = courseOf(quiz);
  return store.enrollments.some(
    (enrollment) => enrollment.userId === learnerId && enrollment.courseId === courseId,
  );
}

describe("quizzes", () => {
  it("does not hand ordering questions over in the correct order", async () => {
    const api = client();
    const ordering = store.quizzes.flatMap((quiz) =>
      quiz.questions
        .filter((question) => question.type === "ORDERING")
        .map((question) => ({ quizId: quiz.id, question })),
    );
    expect(ordering.length, "an ordering question to check").toBeGreaterThan(0);

    for (const { quizId, question } of ordering) {
      const forLearner = await api.quizzes.forLearner(quizId);
      const shown = forLearner.questions.find((item) => item.id === question.id);
      expect(shown?.type).toBe("ORDERING");
      if (shown?.type !== "ORDERING") continue;

      expect(
        shown.items.map((item) => item.id),
        `${question.prompt} arrives pre-answered`,
      ).not.toEqual(question.items.map((item) => item.id));
      expect(shown.items.map((item) => item.id).toSorted()).toEqual(
        question.items.map((item) => item.id).toSorted(),
      );
    }
  });

  it("is stable across calls, so a refetch does not reshuffle mid-quiz", async () => {
    const api = client();
    const quiz = store.quizzes.find((item) =>
      item.questions.some((question) => question.type === "ORDERING"),
    );
    expect(quiz, "a quiz with an ordering question").toBeDefined();
    if (!quiz) return;

    const first = await api.quizzes.forLearner(quiz.id);
    const second = await api.quizzes.forLearner(quiz.id);
    expect(JSON.stringify(first)).toEqual(JSON.stringify(second));
  });

  it("never sends the answer key to the learner", async () => {
    // Every quiz, so as somebody who may open them all: the copy is the same
    // one, and a learner is given it only for a course they are on.
    const api = client("ADMIN");
    for (const quiz of store.quizzes) {
      const forLearner = await api.quizzes.forLearner(quiz.id);
      const serialised = JSON.stringify(forLearner);
      expect(serialised, quiz.title).not.toContain("correctOptionId");
      expect(serialised, quiz.title).not.toContain("correctAnswer");
      expect(serialised, quiz.title).not.toContain("acceptedAnswers");
      expect(serialised, quiz.title).not.toContain("explanation");
    }
  });

  /**
   * Free text is marked by a person, so it scores zero at submit time. Leaving
   * it in the denominator made "Check your thinking" — pass mark 70, one free
   * text question in three — impossible to pass however well you did.
   *
   * The pass itself is a separate question, and deliberately not decided yet:
   * see marking.test.ts. Twenty of thirty points is 67%, under the mark, so
   * until somebody reads the written answer this learner might still fail.
   */
  it("leaves questions a person has to mark out of the score", async () => {
    const api = client();
    const quiz = store.quizzes.find((item) =>
      item.questions.some((question) => question.type === "FREE_TEXT"),
    );
    expect(quiz, "a quiz with a free-text question").toBeDefined();
    if (!quiz) return;
    // On its course first: a quiz is taken by the people on it.
    await api.enrollments.selfEnrol(courseOf(quiz));

    const attempt = await api.quizzes.start(quiz.id);
    const answers: QuizAnswer[] = quiz.questions.map((question) => {
      switch (question.type) {
        case "SINGLE":
          return {
            type: "SINGLE",
            questionId: question.id,
            optionId: question.correctOptionId,
          };
        case "MULTIPLE":
          return {
            type: "MULTIPLE",
            questionId: question.id,
            optionIds: [...question.correctOptionIds],
          };
        case "TRUE_FALSE":
          return {
            type: "TRUE_FALSE",
            questionId: question.id,
            value: question.correctAnswer,
          };
        case "FILL_BLANK":
          return {
            type: "FILL_BLANK",
            questionId: question.id,
            text: question.acceptedAnswers[0] ?? "",
          };
        case "MATCHING":
          return {
            type: "MATCHING",
            questionId: question.id,
            matches: question.pairs.map((pair) => ({
              leftId: pair.id,
              rightId: pair.id,
            })),
          };
        case "ORDERING":
          return {
            type: "ORDERING",
            questionId: question.id,
            itemIds: question.items.map((item) => item.id),
          };
        case "FREE_TEXT":
          return { type: "FREE_TEXT", questionId: question.id, text: "My answer." };
      }
    });

    const graded = await api.quizzes.submit(attempt.id, answers);
    expect(graded.score, "every auto-marked answer correct").toBe(100);
    expect(graded.awaitingMarking).toBe(true);
    expect(
      graded.passed,
      "not claimed while a mark that could sink it is outstanding",
    ).toBe(false);
  });

  it("grades one answer at a time for instant feedback", async () => {
    const api = client();
    const quiz = store.quizzes.find(
      (item) =>
        onLearnersCourse(item) &&
        item.feedbackMode === "INSTANT" &&
        item.questions.length > 0,
    );
    expect(quiz, "an instant-feedback quiz").toBeDefined();
    const question = quiz?.questions.find((item) => item.type === "SINGLE");
    if (!quiz || question?.type !== "SINGLE") return;

    const wrongOption = question.options.find(
      (option) => option.id !== question.correctOptionId,
    );

    const right = {
      type: "SINGLE" as const,
      questionId: question.id,
      optionId: question.correctOptionId,
    };
    const wrong = {
      type: "SINGLE" as const,
      questionId: question.id,
      optionId: wrongOption?.id ?? null,
    };

    const first = await api.quizzes.start(quiz.id);
    const checked = await api.quizzes.checkAnswer(quiz.id, first.id, right);
    expect(checked.correct).toBe(true);
    expect(checked.pointsAwarded).toBe(question.points);
    expect(
      checked.explanation,
      "feedback without a reason is just a verdict",
    ).not.toBeNull();

    const second = await api.quizzes.start(quiz.id);
    const missed = await api.quizzes.checkAnswer(quiz.id, second.id, wrong);
    expect(missed.correct).toBe(false);
    expect(missed.pointsAwarded).toBe(0);
  });

  it("keeps the first answer checked, so checking is not a free look at the key", async () => {
    const api = client();
    const quiz = store.quizzes.find(
      (item) =>
        onLearnersCourse(item) &&
        item.feedbackMode === "INSTANT" &&
        item.questions.length > 0,
    );
    const question = quiz?.questions.find((item) => item.type === "SINGLE");
    if (!quiz || question?.type !== "SINGLE") return;
    const wrongOption = question.options.find(
      (option) => option.id !== question.correctOptionId,
    );

    const attempt = await api.quizzes.start(quiz.id);
    const wrong = await api.quizzes.checkAnswer(quiz.id, attempt.id, {
      type: "SINGLE",
      questionId: question.id,
      optionId: wrongOption?.id ?? null,
    });
    expect(wrong.correct).toBe(false);

    // Asking again with the right option is told about the first answer.
    const again = await api.quizzes.checkAnswer(quiz.id, attempt.id, {
      type: "SINGLE",
      questionId: question.id,
      optionId: question.correctOptionId,
    });
    expect(again.correct).toBe(false);

    // And submitting the right one does not replace it.
    const graded = await api.quizzes.submit(attempt.id, [
      { type: "SINGLE", questionId: question.id, optionId: question.correctOptionId },
    ]);
    const result = graded.results.find((item) => item.questionId === question.id);
    expect(result?.correct).toBe(false);

    // Nor can a submitted attempt be checked against.
    await expect(
      api.quizzes.checkAnswer(quiz.id, attempt.id, {
        type: "SINGLE",
        questionId: question.id,
        optionId: question.correctOptionId,
      }),
    ).rejects.toMatchObject({ code: "NOT_ALLOWED" });
  });
});

describe("who takes a quiz", () => {
  it("is somebody on its course", async () => {
    const api = client();
    const theirs = store.quizzes.find((item) => !onLearnersCourse(item));
    expect(theirs, "a quiz on a course the learner is not on").toBeDefined();
    if (!theirs) return;

    await expect(api.quizzes.start(theirs.id)).rejects.toMatchObject({
      code: "NOT_ALLOWED",
    });
  });

  it("and not a learner reading the answer key", async () => {
    const api = client();
    const quiz = store.quizzes[0];
    if (!quiz) return;
    await expect(api.quizzes.forAuthor(quiz.id)).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});

describe("assignments", () => {
  it("replaces the submission on a resubmit rather than orphaning it", async () => {
    const api = client();
    const returned = store.submissions.find((s) => s.status === "NEEDS_REVISION");
    expect(returned, "a returned submission").toBeDefined();
    if (!returned) return;

    const before = await api.assignments.mySubmission(returned.assignmentId);
    expect(before?.status).toBe("NEEDS_REVISION");

    const uploaded = await api.files.upload(
      { purpose: "SUBMISSION", assignmentId: returned.assignmentId },
      new File(["%PDF-1.7"], "near-miss-v2.pdf", { type: "application/pdf" }),
    );

    const after = await api.assignments.submit({
      assignmentId: returned.assignmentId,
      text: "Second go, with the prevention step spelled out.",
      fileIds: [uploaded.id],
    });
    expect(after.status).toBe("SUBMITTED");
    expect(after.grade).toBeNull();
    expect(after.feedback).toBeNull();

    const found = await api.assignments.mySubmission(returned.assignmentId);
    expect(found?.id, "the resubmission is the one that comes back").toBe(after.id);
    expect(found?.text).toBe("Second go, with the prevention step spelled out.");
  });

  it("keeps the feedback that sent it back in the history", async () => {
    const api = client();
    const returned = store.submissions.find((s) => s.status === "NEEDS_REVISION");
    if (!returned) return;

    const after = await api.assignments.submit({
      assignmentId: returned.assignmentId,
      text: "Second go.",
      fileIds: [],
    });

    expect(after.history.map((event) => event.kind)).toEqual([
      "SUBMITTED",
      "RETURNED",
      "SUBMITTED",
    ]);
    expect(after.history[1]?.note, "the note that asked for a revision").toBeTruthy();
  });
});
