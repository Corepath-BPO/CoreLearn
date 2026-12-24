import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { QuizAttemptSchema, QuizForLearnerSchema } from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * Taking a quiz.
 *
 * Two themes. The learner's copy must not carry the answer key, in any form,
 * anywhere — that is what makes it a quiz rather than a worksheet. And the
 * rules about attempts must be enforced by the API rather than by the
 * interface, because a hidden button is a suggestion.
 */

let app: INestApplication;
let fixture: LearningFixture;
let ada: string;
let bo: string;

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    get: (url: string) =>
      agent.get(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
    post: (url: string) =>
      agent.post(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

async function startAttempt(cookie: string): Promise<string> {
  const response = await api()
    .post(`/api/v1/quizzes/${fixture.quizId}/attempts`)
    .set("Cookie", cookie)
    .expect(201);
  return response.body.id as string;
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  ada = await signIn(fixture.learnerEmail);
  bo = await signIn(fixture.otherLearnerEmail);
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(async () => {
  await fixture.owner.quizAttempt.deleteMany({ where: { quizId: fixture.quizId } });
  await fixture.owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });
  await fixture.owner.pointsEvent.deleteMany({ where: { tenantId: fixture.tenantId } });

  await api()
    .post(`/api/v1/enrollments/self/${fixture.courseId}`)
    .set("Cookie", ada)
    .expect(200);
});

describe("the learner's copy of a quiz", () => {
  it("carries no answer key", async () => {
    const response = await api()
      .get(`/api/v1/quizzes/${fixture.quizId}/learner`)
      .set("Cookie", ada)
      .expect(200);

    const quiz = QuizForLearnerSchema.parse(response.body);
    const serialised = JSON.stringify(response.body);

    expect(quiz.questionCount).toBe(1);
    expect(serialised).not.toContain("correctOptionId");
    // The id of the right option still appears — it has to, it is an option —
    // but nothing says which one it is.
    expect(serialised).not.toContain("explanation");
    expect(serialised).not.toContain("The right one.");
  });

  it("is refused to somebody with no session", async () => {
    await api().get(`/api/v1/quizzes/${fixture.quizId}/learner`).expect(401);
  });

  it("is not the author's copy, which a learner may not have", async () => {
    // The endpoint that would turn a quiz into a worksheet with the answers
    // printed on it.
    await api()
      .get(`/api/v1/quizzes/${fixture.quizId}/author`)
      .set("Cookie", ada)
      .expect(403);
  });
});

describe("attempts", () => {
  it("numbers them in order", async () => {
    const first = await api()
      .post(`/api/v1/quizzes/${fixture.quizId}/attempts`)
      .set("Cookie", ada)
      .expect(201);

    expect(QuizAttemptSchema.parse(first.body).attemptNumber).toBe(1);

    const second = await api()
      .post(`/api/v1/quizzes/${fixture.quizId}/attempts`)
      .set("Cookie", ada)
      .expect(201);

    expect(QuizAttemptSchema.parse(second.body).attemptNumber).toBe(2);
  });

  it("never answers presses of Start at once with a 500", async () => {
    // F11: both requests counted 0 taken and asked for attempt 1; the unique
    // index refused the second, which used to leave as a 500. Whether the
    // presses overlap here is up to the scheduler, so this only checks that
    // no outcome is a 5xx. What the losing press gets back is pinned down,
    // deterministically, in quizzes.service.test.ts.
    const presses = await Promise.all(
      Array.from({ length: 4 }, () =>
        api().post(`/api/v1/quizzes/${fixture.quizId}/attempts`).set("Cookie", ada),
      ),
    );

    for (const press of presses) {
      expect(press.status).toBeLessThan(500);
    }
    const opened = presses.filter((press) => press.status === 201);
    expect(opened.length).toBeGreaterThan(0);

    const stored = await fixture.owner.quizAttempt.findMany({
      where: {
        quizId: fixture.quizId,
        userId: QuizAttemptSchema.parse(opened[0]!.body).userId,
      },
    });
    // However the presses interleaved, the quiz's limit of two still holds.
    expect(stored.length).toBeLessThanOrEqual(2);
  });

  it("refuses more than the quiz allows", async () => {
    await startAttempt(ada);
    await startAttempt(ada);

    const third = await api()
      .post(`/api/v1/quizzes/${fixture.quizId}/attempts`)
      .set("Cookie", ada)
      .expect(422);

    expect(third.body.message).toContain("2 attempts");
  });

  it("counts them per person", async () => {
    await startAttempt(ada);
    await startAttempt(ada);

    // Ada has used hers. Bo, on the course too, has not.
    await api()
      .post(`/api/v1/enrollments/self/${fixture.courseId}`)
      .set("Cookie", bo)
      .expect(200);
    await api()
      .post(`/api/v1/quizzes/${fixture.quizId}/attempts`)
      .set("Cookie", bo)
      .expect(201);
  });

  it("lists only your own", async () => {
    await startAttempt(ada);

    const mine = await api()
      .get(`/api/v1/quizzes/${fixture.quizId}/attempts`)
      .set("Cookie", ada)
      .expect(200);

    const theirs = await api()
      .get(`/api/v1/quizzes/${fixture.quizId}/attempts`)
      .set("Cookie", bo)
      .expect(200);

    expect(mine.body).toHaveLength(1);
    expect(theirs.body).toHaveLength(0);
  });
});

describe("submitting", () => {
  it("marks a right answer and passes", async () => {
    const attemptId = await startAttempt(ada);

    const response = await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", ada)
      .send({
        answers: [
          {
            type: "SINGLE",
            questionId: fixture.questionId,
            optionId: fixture.rightOptionId,
          },
        ],
      })
      .expect(200);

    const attempt = QuizAttemptSchema.parse(response.body);
    expect(attempt.score).toBe(100);
    expect(attempt.passed).toBe(true);
  });

  it("marks a wrong answer and fails", async () => {
    const attemptId = await startAttempt(ada);

    const response = await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", ada)
      .send({
        answers: [
          {
            type: "SINGLE",
            questionId: fixture.questionId,
            optionId: fixture.wrongOptionId,
          },
        ],
      })
      .expect(200);

    expect(response.body.score).toBe(0);
    expect(response.body.passed).toBe(false);
  });

  it("refuses a second submission of the same attempt", async () => {
    // Otherwise somebody keeps trying answers against one attempt until it
    // passes, and the attempt limit means nothing.
    const attemptId = await startAttempt(ada);

    await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", ada)
      .send({ answers: [] })
      .expect(200);

    await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", ada)
      .send({ answers: [] })
      .expect(422);
  });

  it("refuses somebody submitting another person's attempt", async () => {
    const attemptId = await startAttempt(ada);

    await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", bo)
      .send({
        answers: [
          {
            type: "SINGLE",
            questionId: fixture.questionId,
            optionId: fixture.rightOptionId,
          },
        ],
      })
      .expect(403);
  });
});

describe("what passing sets off", () => {
  async function passIt(): Promise<void> {
    const attemptId = await startAttempt(ada);
    await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", ada)
      .send({
        answers: [
          {
            type: "SINGLE",
            questionId: fixture.questionId,
            optionId: fixture.rightOptionId,
          },
        ],
      })
      .expect(200);
  }

  it("completes the unit the quiz belongs to", async () => {
    // Recorded here rather than by the client calling /progress afterwards,
    // because that would be a second request and second requests get lost.
    await passIt();

    const progress = await fixture.owner.unitProgress.findFirst({
      where: { unitId: fixture.quizUnitId },
      select: { status: true },
    });

    expect(progress?.status).toBe("COMPLETED");
  });

  it("awards the points once, however many times it is passed", async () => {
    await passIt();
    await passIt();

    const events = await fixture.owner.pointsEvent.findMany({
      where: { tenantId: fixture.tenantId, reason: "QUIZ_PASSED" },
      select: { id: true },
    });

    expect(events).toHaveLength(1);
  });

  it("adds the perfect-score bonus on top", async () => {
    await passIt();

    const perfect = await fixture.owner.pointsEvent.findMany({
      where: { tenantId: fixture.tenantId, reason: "PERFECT_QUIZ" },
      select: { amount: true },
    });

    expect(perfect).toHaveLength(1);
    expect(perfect[0]?.amount).toBe(60);
  });

  it("is what finally completes a course whose rule needs the quiz", async () => {
    const enrollment = await fixture.owner.enrollment.findFirstOrThrow({
      where: { courseId: fixture.courseId },
      select: { id: true },
    });

    // Opened long enough ago to have been read and watched. DECISIONS 268.
    await fixture.openedAgo(enrollment.id, fixture.textUnitId);
    await fixture.openedAgo(enrollment.id, fixture.videoUnitId);
    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({ enrollmentId: enrollment.id, unitId: fixture.textUnitId, completed: true })
      .expect(200);

    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({
        enrollmentId: enrollment.id,
        unitId: fixture.videoUnitId,
        completed: true,
        positionSeconds: 100,
        watchedSeconds: 100,
      })
      .expect(200);

    await passIt();

    const after = await fixture.owner.enrollment.findUniqueOrThrow({
      where: { id: enrollment.id },
      select: { status: true, progressPercent: true, completedAt: true },
    });

    expect(after.status).toBe("COMPLETED");
    expect(after.progressPercent).toBe(100);
    expect(after.completedAt).not.toBeNull();
  });
});

describe("instant feedback", () => {
  it("is refused on a quiz that gives feedback only at the end", async () => {
    /*
     * Otherwise this endpoint is an oracle: ask it about each option in turn
     * and it says which is right, before any answer has been committed.
     */
    const attemptId = await startAttempt(ada);
    const response = await api()
      .post(`/api/v1/quizzes/${fixture.quizId}/check`)
      .set("Cookie", ada)
      .send({
        attemptId,
        answer: {
          type: "SINGLE",
          questionId: fixture.questionId,
          optionId: fixture.rightOptionId,
        },
      })
      .expect(422);

    expect(response.body.message).toContain("after you submit");
  });
});

describe("marking written answers", () => {
  let writtenQuestionId: string;

  beforeEach(async () => {
    const question = await fixture.owner.question.create({
      data: {
        quizId: fixture.quizId,
        tenantId: fixture.tenantId,
        order: 1,
        type: "FREE_TEXT",
        prompt: "Say why, in your own words.",
        explanation: null,
        points: 10,
        body: { sampleAnswer: "Because of the reason." },
      },
      select: { id: true },
    });

    writtenQuestionId = question.id;
  });

  afterEach(async () => {
    await fixture.owner.question.deleteMany({ where: { type: "FREE_TEXT" } });
  });

  it("puts a written answer in the queue and holds the attempt open", async () => {
    const attemptId = await startAttempt(ada);

    const submitted = await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", ada)
      .send({
        answers: [
          {
            type: "SINGLE",
            questionId: fixture.questionId,
            optionId: fixture.rightOptionId,
          },
          { type: "FREE_TEXT", questionId: writtenQuestionId, text: "Because." },
        ],
      })
      .expect(200);

    const attempt = QuizAttemptSchema.parse(submitted.body);

    expect(attempt.awaitingMarking).toBe(true);
    // Passing and then un-passing when the written answer is read would be
    // worse than waiting.
    expect(attempt.passed).toBe(false);
    // The marked part only, out of what those questions were worth.
    expect(attempt.score).toBe(100);
  });

  it("shows the marker the prompt, the answer and the sample", async () => {
    const attemptId = await startAttempt(ada);
    await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", ada)
      .send({
        answers: [
          { type: "FREE_TEXT", questionId: writtenQuestionId, text: "My reasoning." },
        ],
      })
      .expect(200);

    const admin = await fixture.owner.user.update({
      where: {
        tenantId_email: { tenantId: fixture.tenantId, email: "bo@fixture.example" },
      },
      data: { role: "ADMIN" },
      select: { id: true },
    });
    expect(admin.id).toBeTruthy();

    const marker = await signIn(fixture.otherLearnerEmail);

    const queue = await api()
      .get("/api/v1/quizzes/marking-queue")
      .set("Cookie", marker)
      .expect(200);

    expect(queue.body.total).toBe(1);
    const pending = queue.body.items[0];
    expect(pending.answerText).toBe("My reasoning.");
    expect(pending.sampleAnswer).toBe("Because of the reason.");
    expect(pending.pointsAvailable).toBe(10);
    expect(pending.courseTitle).toBe("Fixture Course");

    // Put Bo back, so the next test starts where it expects to.
    await fixture.owner.user.update({
      where: {
        tenantId_email: { tenantId: fixture.tenantId, email: "bo@fixture.example" },
      },
      data: { role: "LEARNER" },
    });
  });

  it("is refused to a learner", async () => {
    await api().get("/api/v1/quizzes/marking-queue").set("Cookie", ada).expect(403);
  });

  it("gives an instructor only the answers on courses they teach", async () => {
    const attemptId = await startAttempt(ada);
    await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", ada)
      .send({
        answers: [{ type: "FREE_TEXT", questionId: writtenQuestionId, text: "Mine." }],
      })
      .expect(200);

    const cleo = await signIn(fixture.instructorEmail);
    const queue = () =>
      api().get("/api/v1/quizzes/marking-queue").set("Cookie", cleo).expect(200);

    // Cleo teaches nothing yet, so the fixture course's answer is not hers.
    expect((await queue()).body.total).toBe(0);
    await api()
      .post("/api/v1/quizzes/mark")
      .set("Cookie", cleo)
      .send({
        attemptId,
        questionId: writtenQuestionId,
        pointsAwarded: 10,
        comment: "Yes.",
      })
      .expect(403);

    const cleoRow = await fixture.owner.user.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, email: fixture.instructorEmail },
      select: { id: true },
    });
    const link = {
      courseId: fixture.courseId,
      userId: cleoRow.id,
      tenantId: fixture.tenantId,
    };
    await fixture.owner.courseInstructor.create({ data: link });
    try {
      expect((await queue()).body.total).toBe(1);
    } finally {
      await fixture.owner.courseInstructor.deleteMany({ where: link });
    }
  });

  it("counts on the dashboard what the queue lists, two answers being two", async () => {
    // A second written question, so one attempt carries two answers to read.
    // The dashboard used to count attempts and the queue lists answers, which
    // made this one on the card and two on the screen it opens.
    const second = await fixture.owner.question.create({
      data: {
        quizId: fixture.quizId,
        tenantId: fixture.tenantId,
        order: 2,
        type: "FREE_TEXT",
        prompt: "And what would you do next?",
        explanation: null,
        points: 10,
        body: { sampleAnswer: "Report it." },
      },
      select: { id: true },
    });

    const attemptId = await startAttempt(ada);
    await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", ada)
      .send({
        answers: [
          { type: "FREE_TEXT", questionId: writtenQuestionId, text: "First." },
          { type: "FREE_TEXT", questionId: second.id, text: "Second." },
        ],
      })
      .expect(200);

    const boRow = {
      tenantId_email: { tenantId: fixture.tenantId, email: "bo@fixture.example" },
    };
    await fixture.owner.user.update({ where: boRow, data: { role: "ADMIN" } });

    try {
      const marker = await signIn(fixture.otherLearnerEmail);

      const [dashboard, answers, submissions] = await Promise.all([
        api().get("/api/v1/reports/dashboard").set("Cookie", marker).expect(200),
        api().get("/api/v1/quizzes/marking-queue").set("Cookie", marker).expect(200),
        api().get("/api/v1/assignments/grading-queue").set("Cookie", marker).expect(200),
      ]);

      expect(answers.body.total).toBe(2);

      const card = (dashboard.body.actions as { kind: string; count: number }[]).find(
        (action) => action.kind === "SUBMISSIONS_TO_GRADE",
      );
      expect(card?.count).toBe(answers.body.total + submissions.body.total);
    } finally {
      await fixture.owner.user.update({ where: boRow, data: { role: "LEARNER" } });
    }
  });
});
