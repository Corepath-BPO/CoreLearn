// @vitest-environment node
import { describe, expect, it } from "vitest";
import { toId, type QuizAnswer } from "@corelearn/contracts";

import { MockConfigStore } from "./config";
import { MockApiClient } from "./mock-client";
import { buildSeed } from "./seed";

/**
 * Written quiz answers, from submitted to marked.
 *
 * M5 kept written questions out of the score because counting them as zero
 * made a quiz with a pass mark of 70 and one written question in three
 * impossible to pass. That was the right fix for the arithmetic and the wrong
 * answer for the learner, who never got the marks either. These are the rules
 * that close the gap: out of the denominator while it waits, back in once
 * somebody has read it.
 */

function client() {
  const config = new MockConfigStore({
    persona: "LEARNER",
    latency: "fast",
    failNextRequest: false,
    emptyMode: false,
  });
  const api = new MockApiClient(config);
  const as = (persona: "ADMIN" | "LEARNER") => {
    config.set({ persona });
    return api;
  };
  return { api, as };
}

const store = buildSeed();

/** The quiz that has a question somebody has to read. */
const writtenQuiz = store.quizzes.find((quiz) =>
  quiz.questions.some((question) => question.type === "FREE_TEXT"),
);

/**
 * Starts an attempt, as somebody on the quiz's course — which is who takes a
 * quiz (COR-27 S-03). The seeded learner is not on this one, so enrols first.
 */
async function sit(api: MockApiClient, quiz: NonNullable<typeof writtenQuiz>) {
  const courseId = store.sections.find((section) =>
    section.units.some((unit) => unit.id === quiz.unitId),
  )?.courseId;
  if (!courseId) throw new Error("The written quiz is on no course.");
  await api.enrollments.selfEnrol(courseId).catch(() => undefined);
  return api.quizzes.start(quiz.id);
}

/** Every answer right, with `written` for the question a person marks. */
function answersFor(
  quiz: NonNullable<typeof writtenQuiz>,
  written: string,
): QuizAnswer[] {
  return quiz.questions.map((question): QuizAnswer => {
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
        return { type: "FREE_TEXT", questionId: question.id, text: written };
    }
  });
}

describe("submitting a written answer", () => {
  it("leaves it out of the score and says it is waiting", async () => {
    expect(writtenQuiz, "a quiz with a written question").toBeDefined();
    if (!writtenQuiz) return;

    const { api } = client();
    const attempt = await sit(api, writtenQuiz);
    const graded = await api.quizzes.submit(
      attempt.id,
      answersFor(writtenQuiz, "I approve every quote under five hundred pounds."),
    );

    expect(graded.awaitingMarking).toBe(true);
    expect(graded.score, "the automatic part, all of it correct").toBe(100);

    const written = graded.results.find(
      (result) =>
        writtenQuiz.questions.find((question) => question.id === result.questionId)
          ?.type === "FREE_TEXT",
    );
    expect(written?.needsMarking).toBe(true);
    expect(written?.pointsAwarded, "no marks before anyone has read it").toBe(0);
    expect(written?.markerComment).toBeNull();
  });

  /**
   * A blank is not waiting for anybody. Treating it as pending would put an
   * empty box in somebody's queue, and — worse — would hold the whole question
   * out of the denominator, so leaving it blank would cost nothing.
   */
  it("counts a blank one as a miss rather than queueing it", async () => {
    expect(writtenQuiz).toBeDefined();
    if (!writtenQuiz) return;

    const { api } = client();
    const attempt = await sit(api, writtenQuiz);
    const graded = await api.quizzes.submit(attempt.id, answersFor(writtenQuiz, "   "));

    expect(graded.awaitingMarking).toBe(false);

    const writtenQuestion = writtenQuiz.questions.find(
      (question) => question.type === "FREE_TEXT",
    );
    const auto = writtenQuiz.questions
      .filter((question) => question.type !== "FREE_TEXT")
      .reduce((sum, question) => sum + question.points, 0);
    const everything = auto + (writtenQuestion?.points ?? 0);

    expect(graded.score, "scored over the whole quiz, blank included").toBe(
      Math.round((auto / everything) * 100),
    );
  });
});

describe("a pass that is not settled yet", () => {
  /**
   * The auto-marked part of "Check your thinking" is 20 of 30 points, and the
   * pass mark is 70. Scoring the auto part on its own gives 100%, which looks
   * like a pass and is not one: a zero on the written answer lands at 67%.
   * Telling somebody they passed and taking it back later is worse than making
   * them wait, so the pass is only claimed when it cannot be withdrawn.
   */
  it("holds the pass back while a mark could still sink it", async () => {
    expect(writtenQuiz).toBeDefined();
    if (!writtenQuiz) return;

    const written = writtenQuiz.questions.find(
      (question) => question.type === "FREE_TEXT",
    );
    const everything = writtenQuiz.questions.reduce(
      (sum, question) => sum + question.points,
      0,
    );
    const auto = everything - (written?.points ?? 0);
    expect(
      Math.round((auto / everything) * 100),
      "a quiz where the auto part alone does not clear the mark",
    ).toBeLessThan(writtenQuiz.passMark);

    const { api, as } = client();
    const attempt = await sit(api, writtenQuiz);
    const graded = await api.quizzes.submit(
      attempt.id,
      answersFor(writtenQuiz, "Something worth reading."),
    );

    expect(graded.score, "the part that has been marked").toBe(100);
    expect(graded.passed).toBe(false);

    const marked = await as("ADMIN").quizzes.markAnswer({
      attemptId: toId(graded.id),
      questionId: toId(written?.id ?? ""),
      pointsAwarded: written?.points ?? 0,
      comment: "Full marks.",
    });
    expect(marked.passed, "settled once the mark is in").toBe(true);
  });

  /**
   * The person marking is not the person who sat the quiz, so completing the
   * lesson has to go through the enrolment. Without it a learner would be told
   * they had passed and left looking at a lesson that never ticked over.
   */
  it("finishes the lesson when the pass only arrives with the mark", async () => {
    const { as } = client();
    const admin = as("ADMIN");
    const waiting = (await admin.quizzes.markingQueue()).items[0];
    expect(waiting, "a seeded answer waiting to be read").toBeDefined();
    if (!waiting) return;

    const section = store.sections.find((candidate) =>
      candidate.units.some((unit) => unit.id === writtenQuiz?.unitId),
    );
    const courseId = section?.courseId ?? "";

    const before = (
      await admin.enrollments.list({ userId: waiting.userId, limit: 50 })
    ).items.find((row) => row.courseId === courseId);
    expect(before, "the learner is enrolled on the course").toBeDefined();
    if (!before) return;

    const marked = await admin.quizzes.markAnswer({
      attemptId: toId(waiting.attemptId),
      questionId: toId(waiting.questionId),
      pointsAwarded: waiting.pointsAvailable,
      comment: "Full marks.",
    });
    expect(marked.passed, "full marks clears the pass mark").toBe(true);

    const after = (
      await admin.enrollments.list({ userId: waiting.userId, limit: 50 })
    ).items.find((row) => row.courseId === courseId);

    expect(after?.unitsRemaining, "the lesson the quiz is on is now behind them").toBe(
      before.unitsRemaining - 1,
    );
  });
});

describe("the marking queue", () => {
  it("lists what was written, with the question and the sample answer", async () => {
    const { as } = client();
    const api = as("ADMIN");
    const queue = await api.quizzes.markingQueue();

    expect(queue.items.length, "the seed leaves answers waiting").toBeGreaterThan(0);

    const first = queue.items[0];
    expect(first).toBeDefined();
    if (!first) return;

    expect(first.answerText.length).toBeGreaterThan(0);
    expect(first.prompt.length).toBeGreaterThan(0);
    expect(first.courseTitle.length).toBeGreaterThan(0);
    expect(first.pointsAvailable).toBeGreaterThan(0);

    const times = queue.items.map((item) => new Date(item.submittedAt).getTime());
    expect(times, "oldest first, so nobody is starved").toEqual(times.toSorted());
  });

  it("drops the answer once it has been marked", async () => {
    const { as } = client();
    const api = as("ADMIN");
    const before = await api.quizzes.markingQueue();
    const item = before.items[0];
    expect(item).toBeDefined();
    if (!item) return;

    await api.quizzes.markAnswer({
      attemptId: toId(item.attemptId),
      questionId: toId(item.questionId),
      pointsAwarded: item.pointsAvailable,
      comment: "A real example with the condition spelled out. Full marks.",
    });

    const after = await api.quizzes.markingQueue();
    expect(after.items.length).toBe(before.items.length - 1);
    expect(
      after.items.some(
        (row) => row.attemptId === item.attemptId && row.questionId === item.questionId,
      ),
    ).toBe(false);
  });
});

describe("marking one answer", () => {
  it("rescores the attempt over the whole quiz", async () => {
    expect(writtenQuiz).toBeDefined();
    if (!writtenQuiz) return;

    const { api, as } = client();
    const attempt = await sit(api, writtenQuiz);
    const graded = await api.quizzes.submit(
      attempt.id,
      answersFor(writtenQuiz, "I approve every quote under five hundred pounds."),
    );
    const written = writtenQuiz.questions.find(
      (question) => question.type === "FREE_TEXT",
    );
    expect(written).toBeDefined();
    if (!written) return;

    const half = Math.floor(written.points / 2);
    const marked = await as("ADMIN").quizzes.markAnswer({
      attemptId: toId(graded.id),
      questionId: toId(written.id),
      pointsAwarded: half,
      comment: "Names the task but not what would have to be true first.",
    });

    expect(marked.awaitingMarking).toBe(false);

    const everything = writtenQuiz.questions.reduce(
      (sum, question) => sum + question.points,
      0,
    );
    const earned = everything - written.points + half;
    expect(marked.score).toBe(Math.round((earned / everything) * 100));
    expect(marked.passed).toBe(marked.score >= writtenQuiz.passMark);

    const result = marked.results.find((item) => item.questionId === written.id);
    expect(result?.needsMarking).toBe(false);
    expect(result?.pointsAwarded).toBe(half);
    expect(result?.correct, "half marks is still getting somewhere").toBe(half > 0);
    expect(result?.markerComment).toBe(
      "Names the task but not what would have to be true first.",
    );
  });

  it("refuses more points than the question is worth", async () => {
    expect(writtenQuiz).toBeDefined();
    if (!writtenQuiz) return;

    const { api, as } = client();
    const attempt = await sit(api, writtenQuiz);
    const graded = await api.quizzes.submit(
      attempt.id,
      answersFor(writtenQuiz, "Something worth reading."),
    );
    const written = writtenQuiz.questions.find(
      (question) => question.type === "FREE_TEXT",
    );
    if (!written) return;

    await expect(
      as("ADMIN").quizzes.markAnswer({
        attemptId: toId(graded.id),
        questionId: toId(written.id),
        pointsAwarded: written.points + 1,
        comment: "Generous.",
      }),
    ).rejects.toThrow();
  });
});
