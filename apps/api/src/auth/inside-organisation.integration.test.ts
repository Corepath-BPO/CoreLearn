import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { StoredFileSchema } from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * What people inside one organisation may reach of each other's — the holes
 * a security review found (COR-27), each pinned by the request that used to
 * get through. DECISIONS 282.
 *
 * Cleo is an instructor who, unless a test makes her one, does not teach the
 * fixture course: she stands for "an instructor, but not of this course". Ada
 * is enrolled on it; Bo is a learner who is not.
 */

let app: INestApplication;
let fixture: LearningFixture;
let ada: string;
let bo: string;
let cleo: string;
let eve: string;
let cleoId: string;
let adaId: string;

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

async function idOf(email: string): Promise<string> {
  const user = await fixture.owner.user.findFirstOrThrow({
    where: { tenantId: fixture.tenantId, email },
    select: { id: true },
  });
  return user.id;
}

async function cleoTeaches(): Promise<void> {
  await fixture.owner.courseInstructor.create({
    data: { courseId: fixture.courseId, userId: cleoId, tenantId: fixture.tenantId },
  });
}

async function setFeedback(mode: "INSTANT" | "AFTER_SUBMIT"): Promise<void> {
  await fixture.owner.quiz.update({
    where: { id: fixture.quizId },
    data: { feedbackMode: mode },
  });
}

async function startAttempt(cookie: string): Promise<string> {
  const response = await api()
    .post(`/api/v1/quizzes/${fixture.quizId}/attempts`)
    .set("Cookie", cookie)
    .expect(201);
  return response.body.id as string;
}

const answer = (optionId: string) => ({
  type: "SINGLE" as const,
  questionId: fixture.questionId,
  optionId,
});

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  ada = await signIn(fixture.learnerEmail);
  bo = await signIn(fixture.otherLearnerEmail);
  cleo = await signIn(fixture.instructorEmail);
  eve = await signIn(fixture.adminEmail);
  cleoId = await idOf(fixture.instructorEmail);
  adaId = await idOf(fixture.learnerEmail);
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(async () => {
  await fixture.owner.courseInstructor.deleteMany({
    where: { courseId: fixture.courseId },
  });
  await fixture.owner.course.update({
    where: { id: fixture.courseId },
    data: { status: "PUBLISHED" },
  });
  await setFeedback("AFTER_SUBMIT");
  await fixture.owner.quizAttempt.deleteMany({ where: { quizId: fixture.quizId } });
  await fixture.owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });

  await api()
    .post(`/api/v1/enrollments/self/${fixture.courseId}`)
    .set("Cookie", ada)
    .expect(200);
});

describe("S-02: a quiz's answer key", () => {
  it("is not readable by an instructor of another course", async () => {
    await api()
      .get(`/api/v1/quizzes/${fixture.quizId}/author`)
      .set("Cookie", cleo)
      .expect(403);
  });

  it("is not overwritable by an instructor of another course", async () => {
    const authored = await api()
      .get(`/api/v1/quizzes/${fixture.quizId}/author`)
      .set("Cookie", eve)
      .expect(200);
    const quiz = authored.body as Record<string, unknown>;

    await api()
      .post("/api/v1/quizzes/save")
      .set("Cookie", cleo)
      .send({
        quizId: fixture.quizId,
        title: "Taken over",
        passMark: quiz.passMark,
        timeLimitSeconds: quiz.timeLimitSeconds,
        attemptsAllowed: quiz.attemptsAllowed,
        shuffleQuestions: quiz.shuffleQuestions,
        feedbackMode: quiz.feedbackMode,
        questions: quiz.questions,
      })
      .expect(403);

    const after = await fixture.owner.quiz.findUniqueOrThrow({
      where: { id: fixture.quizId },
      select: { title: true },
    });
    expect(after.title).not.toBe("Taken over");
  });

  it("is the instructor's once they teach the course", async () => {
    await cleoTeaches();
    await api()
      .get(`/api/v1/quizzes/${fixture.quizId}/author`)
      .set("Cookie", cleo)
      .expect(200);
  });
});

describe("F01: the builder's copy of a course", () => {
  it("is refused to a learner, enrolled or not", async () => {
    await api()
      .get(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", ada)
      .expect(403);
    await api()
      .get(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", bo)
      .expect(403);
  });

  it("is refused to an instructor of another course", async () => {
    await api()
      .get(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", cleo)
      .expect(403);
  });

  it("is given to an administrator and to the course's instructor", async () => {
    await api()
      .get(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", eve)
      .expect(200);
    await cleoTeaches();
    await api()
      .get(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", cleo)
      .expect(200);
  });

  it("leaves the lesson rail to learners, except for a draft", async () => {
    const outline = `/api/v1/courses/id/${fixture.courseId}/outline`;
    await api().get(outline).set("Cookie", ada).expect(200);

    await fixture.owner.course.update({
      where: { id: fixture.courseId },
      data: { status: "DRAFT" },
    });
    await api().get(outline).set("Cookie", ada).expect(404);
    await api().get(outline).set("Cookie", eve).expect(200);
  });
});

describe("S-03: a quiz", () => {
  it("is not taken by a learner who is not on the course", async () => {
    await api()
      .post(`/api/v1/quizzes/${fixture.quizId}/attempts`)
      .set("Cookie", bo)
      .expect(422);
  });

  it("is not submitted by a learner who has left the course", async () => {
    const attemptId = await startAttempt(ada);
    await fixture.owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });

    await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", ada)
      .send({ answers: [answer(fixture.rightOptionId)] })
      .expect(422);
  });

  it("is previewed by somebody who may edit the course", async () => {
    await startAttempt(eve);
    await cleoTeaches();
    await startAttempt(cleo);
  });
});

describe("S-04: checking an answer", () => {
  beforeEach(async () => {
    await setFeedback("INSTANT");
  });

  it("needs an attempt", async () => {
    await api()
      .post(`/api/v1/quizzes/${fixture.quizId}/check`)
      .set("Cookie", ada)
      .send({ answer: answer(fixture.rightOptionId) })
      .expect(422);
  });

  it("keeps the first answer checked, which is the one that counts", async () => {
    const attemptId = await startAttempt(ada);
    const check = (optionId: string) =>
      api()
        .post(`/api/v1/quizzes/${fixture.quizId}/check`)
        .set("Cookie", ada)
        .send({ attemptId, answer: answer(optionId) })
        .expect(200);

    expect((await check(fixture.wrongOptionId)).body.correct).toBe(false);
    // Asking again with the right option is not a second guess.
    expect((await check(fixture.rightOptionId)).body.correct).toBe(false);

    const submitted = await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", ada)
      .send({ answers: [answer(fixture.rightOptionId)] })
      .expect(200);
    expect(submitted.body.passed).toBe(false);
  });

  it("is refused on somebody else's attempt, and on a submitted one", async () => {
    const attemptId = await startAttempt(ada);
    await api()
      .post(`/api/v1/quizzes/${fixture.quizId}/check`)
      .set("Cookie", eve)
      .send({ attemptId, answer: answer(fixture.rightOptionId) })
      .expect(403);

    await api()
      .post(`/api/v1/quizzes/attempts/${attemptId}/submit`)
      .set("Cookie", ada)
      .send({ answers: [answer(fixture.wrongOptionId)] })
      .expect(200);
    await api()
      .post(`/api/v1/quizzes/${fixture.quizId}/check`)
      .set("Cookie", ada)
      .send({ attemptId, answer: answer(fixture.rightOptionId) })
      .expect(422);
  });
});

describe("S-05: a learner's hand-in", () => {
  let fileUrl: string;

  beforeAll(async () => {
    const section = await fixture.owner.section.findFirstOrThrow({
      where: { courseId: fixture.courseId },
      select: { id: true },
    });
    await api()
      .post("/api/v1/units")
      .set("Cookie", eve)
      .send({ sectionId: section.id, title: "Hand it in", type: "ASSIGNMENT" })
      .expect(201);
    const assignment = await fixture.owner.assignment.findFirstOrThrow({
      where: { tenantId: fixture.tenantId },
      select: { id: true },
    });

    const uploaded = await api()
      .post(`/api/v1/files?purpose=SUBMISSION&assignmentId=${assignment.id}`)
      .set("Cookie", ada)
      .attach(
        "file",
        Buffer.from("%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n"),
        "essay.pdf",
      )
      .expect(201);
    const file = StoredFileSchema.parse(uploaded.body);
    fileUrl = file.url;

    await api()
      .post("/api/v1/assignments/submit")
      .set("Cookie", ada)
      .send({ assignmentId: assignment.id, text: "", fileIds: [file.id] })
      .expect(200);
  });

  it("is not downloadable by an instructor of another course", async () => {
    await api().get(fileUrl).set("Cookie", cleo).expect(404);
  });

  it("is downloadable by its uploader, an administrator and the course's instructor", async () => {
    await api().get(fileUrl).set("Cookie", ada).expect(200);
    await api().get(fileUrl).set("Cookie", eve).expect(200);
    await cleoTeaches();
    await api().get(fileUrl).set("Cookie", cleo).expect(200);
  });
});

describe("S-06: people's records", () => {
  beforeAll(async () => {
    await fixture.owner.user.update({
      where: { id: adaId },
      data: { department: "Operations", lastActiveAt: new Date() },
    });
  });

  it("are a directory without records for an instructor", async () => {
    const list = await api().get("/api/v1/users").set("Cookie", cleo).expect(200);
    const row = (list.body.items as { id: string }[]).find(
      (item) => item.id === adaId,
    ) as Record<string, unknown> | undefined;

    expect(row?.email).toBe(fixture.learnerEmail);
    expect((row?.customFields as { department: unknown }).department).toBeNull();
    expect(row?.lastActiveAt).toBeNull();
  });

  it("are whole for an administrator", async () => {
    const list = await api().get("/api/v1/users").set("Cookie", eve).expect(200);
    const row = (list.body.items as { id: string }[]).find(
      (item) => item.id === adaId,
    ) as Record<string, unknown> | undefined;

    expect((row?.customFields as { department: unknown }).department).toBe("Operations");
    expect(row?.lastActiveAt).not.toBeNull();
  });

  it("are not opened one by one by an instructor", async () => {
    await api().get(`/api/v1/users/${adaId}`).set("Cookie", cleo).expect(403);
    await api().get(`/api/v1/users/${adaId}`).set("Cookie", eve).expect(200);
  });
});
