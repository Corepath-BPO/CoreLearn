import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * Who may read a quiz's questions and an assignment's brief, upload a file for
 * the assignment and hand work in (DECISIONS 319). The ids of both are in the course detail even when the
 * lesson's content is withheld (315), so an id proves nothing: each route asks
 * for an enrolment on the course, or the right to edit it.
 *
 * Somebody on the course also waits for the lesson to open (267). Whoever may
 * edit it reads the brief regardless, since they write it and mark against it.
 *
 * Ada is on the course and Bo is not. Cleo is an instructor who, unless a
 * test makes her one, does not teach it. Eve is an administrator.
 */

const QUESTION = "Which one is right?";
const BRIEF = "Photograph the fire exit nearest your desk.";

let app: INestApplication;
let fixture: LearningFixture;
let ada: string;
let bo: string;
let cleo: string;
let eve: string;
let cleoId: string;
let assignmentId: string;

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

const readQuiz = (cookie: string) =>
  api().get(`/api/v1/quizzes/${fixture.quizId}/learner`).set("Cookie", cookie);

const readBrief = (cookie: string) =>
  api().get(`/api/v1/assignments/${assignmentId}`).set("Cookie", cookie);

const handIn = (cookie: string) =>
  api()
    .post("/api/v1/assignments/submit")
    .set("Cookie", cookie)
    .send({ assignmentId, text: "It is by the lift.", fileIds: [] });

const PDF = Buffer.from("%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n");

const uploadFile = (cookie: string) =>
  api()
    .post(`/api/v1/files?purpose=SUBMISSION&assignmentId=${assignmentId}`)
    .set("Cookie", cookie)
    .attach("file", PDF, "exit.pdf");

const submissions = () => fixture.owner.submission.count({ where: { assignmentId } });

const uploads = () =>
  fixture.owner.storedFile.count({
    where: { tenantId: fixture.tenantId, purpose: "SUBMISSION" },
  });

async function setCourse(data: {
  status?: "DRAFT" | "PUBLISHED";
  visibility?: "CATALOG" | "ASSIGNED_ONLY";
  lessonsInOrder?: boolean;
}): Promise<void> {
  await fixture.owner.course.update({ where: { id: fixture.courseId }, data });
}

/** They join while it is published in the catalogue; then it is assigned-only. */
async function join(...cookies: string[]): Promise<void> {
  await setCourse({ status: "PUBLISHED", visibility: "CATALOG" });
  for (const cookie of cookies) {
    await api()
      .post(`/api/v1/enrollments/self/${fixture.courseId}`)
      .set("Cookie", cookie)
      .expect(200);
  }
  await setCourse({ visibility: "ASSIGNED_ONLY" });
}

async function cleoTeaches(): Promise<void> {
  await fixture.owner.courseInstructor.create({
    data: { courseId: fixture.courseId, userId: cleoId, tenantId: fixture.tenantId },
  });
}

async function finishTheLessonsBefore(): Promise<void> {
  const { id: enrollmentId } = await fixture.owner.enrollment.findFirstOrThrow({
    where: { courseId: fixture.courseId },
    select: { id: true },
  });
  const done = { status: "COMPLETED" as const, completedAt: new Date() };
  for (const unitId of [fixture.textUnitId, fixture.videoUnitId, fixture.quizUnitId]) {
    await fixture.owner.unitProgress.upsert({
      where: { enrollmentId_unitId: { enrollmentId, unitId } },
      create: { enrollmentId, unitId, tenantId: fixture.tenantId, ...done },
      update: done,
    });
  }
}

type Refusal = "NOT_ALLOWED" | "LESSON_LOCKED";

async function expectQuizRefused(cookie: string, code: Refusal): Promise<void> {
  const response = await readQuiz(cookie).expect(422);
  expect(response.body.code).toBe(code);
  expect(JSON.stringify(response.body)).not.toContain(QUESTION);
}

async function expectBriefRefused(cookie: string, code: Refusal): Promise<void> {
  const response = await readBrief(cookie).expect(422);
  expect(response.body.code).toBe(code);
  expect(JSON.stringify(response.body)).not.toContain(BRIEF);
}

async function expectHandInRefused(cookie: string, code: Refusal): Promise<void> {
  const response = await handIn(cookie).expect(422);
  expect(response.body.code).toBe(code);
  expect(await submissions()).toBe(0);
}

async function expectUploadRefused(cookie: string, code: Refusal): Promise<void> {
  const before = await uploads();
  const response = await uploadFile(cookie).expect(422);
  expect(response.body.code).toBe(code);
  expect(await uploads()).toBe(before);
}

async function expectQuizRead(cookie: string): Promise<void> {
  const response = await readQuiz(cookie).expect(200);
  expect(JSON.stringify(response.body)).toContain(QUESTION);
}

async function expectBriefRead(cookie: string): Promise<void> {
  const response = await readBrief(cookie).expect(200);
  expect(response.body.instructions).toBe(BRIEF);
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  ada = await signIn(fixture.learnerEmail);
  bo = await signIn(fixture.otherLearnerEmail);
  cleo = await signIn(fixture.instructorEmail);
  eve = await signIn(fixture.adminEmail);
  cleoId = (
    await fixture.owner.user.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, email: fixture.instructorEmail },
      select: { id: true },
    })
  ).id;

  const section = await fixture.owner.section.findFirstOrThrow({
    where: { courseId: fixture.courseId },
    select: { id: true },
  });
  await api()
    .post("/api/v1/units")
    .set("Cookie", eve)
    .send({ sectionId: section.id, title: "Hand it in", type: "ASSIGNMENT" })
    .expect(201);
  assignmentId = (
    await fixture.owner.assignment.findFirstOrThrow({
      where: { tenantId: fixture.tenantId },
      select: { id: true },
    })
  ).id;
  // With no brief the lesson is still being written, and nothing locks it (233).
  await fixture.owner.assignment.update({
    where: { id: assignmentId },
    data: { instructions: BRIEF },
  });
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(async () => {
  await fixture.owner.submission.deleteMany({ where: { assignmentId } });
  await fixture.owner.storedFile.deleteMany({
    where: { tenantId: fixture.tenantId, purpose: "SUBMISSION" },
  });
  await fixture.owner.courseInstructor.deleteMany({
    where: { courseId: fixture.courseId },
  });
  await fixture.owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });
  await setCourse({ lessonsInOrder: false });
  await join(ada);
});

describe("a learner who is not on an assigned-only course", () => {
  it("does not read its quiz", () => expectQuizRefused(bo, "NOT_ALLOWED"));

  it("does not read its assignment's brief", () => expectBriefRefused(bo, "NOT_ALLOWED"));

  it("does not upload a file for its assignment", () =>
    expectUploadRefused(bo, "NOT_ALLOWED"));

  it("does not hand work in", () => expectHandInRefused(bo, "NOT_ALLOWED"));

  it("includes one who has left it", async () => {
    await fixture.owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });
    await expectQuizRefused(ada, "NOT_ALLOWED");
    await expectBriefRefused(ada, "NOT_ALLOWED");
    await expectUploadRefused(ada, "NOT_ALLOWED");
    await expectHandInRefused(ada, "NOT_ALLOWED");
  });
});

describe("a draft course", () => {
  beforeEach(() => setCourse({ status: "DRAFT", visibility: "CATALOG" }));

  it("is refused to a learner who is not on it", async () => {
    await expectQuizRefused(bo, "NOT_ALLOWED");
    await expectBriefRefused(bo, "NOT_ALLOWED");
    await expectUploadRefused(bo, "NOT_ALLOWED");
    await expectHandInRefused(bo, "NOT_ALLOWED");
  });

  it("is refused to an instructor who does not teach it", async () => {
    await expectQuizRefused(cleo, "NOT_ALLOWED");
    await expectBriefRefused(cleo, "NOT_ALLOWED");
    await expectUploadRefused(cleo, "NOT_ALLOWED");
  });

  it("is previewed by somebody who may edit it", async () => {
    await expectQuizRead(eve);
    await expectBriefRead(eve);

    await cleoTeaches();
    await expectQuizRead(cleo);
    await expectBriefRead(cleo);
  });
});

describe("a learner who has not joined a catalogue course", () => {
  it("is refused all three until they join it", async () => {
    await setCourse({ visibility: "CATALOG" });
    await expectQuizRefused(bo, "NOT_ALLOWED");
    await expectBriefRefused(bo, "NOT_ALLOWED");
    await expectUploadRefused(bo, "NOT_ALLOWED");
    await expectHandInRefused(bo, "NOT_ALLOWED");

    await api()
      .post(`/api/v1/enrollments/self/${fixture.courseId}`)
      .set("Cookie", bo)
      .expect(200);
    await expectQuizRead(bo);
    await expectBriefRead(bo);
    await handIn(bo).expect(200);
  });
});

describe("a learner on the course", () => {
  it("reads the quiz and the brief, and hands work in", async () => {
    await expectQuizRead(ada);
    await expectBriefRead(ada);
    await uploadFile(ada).expect(201);
    await handIn(ada).expect(200);
    expect(await submissions()).toBe(1);
  });

  it("waits for a lesson that has not opened yet", async () => {
    await setCourse({ lessonsInOrder: true });
    await expectQuizRefused(ada, "LESSON_LOCKED");
    await expectBriefRefused(ada, "LESSON_LOCKED");
    await expectUploadRefused(ada, "LESSON_LOCKED");
    await expectHandInRefused(ada, "LESSON_LOCKED");

    await finishTheLessonsBefore();
    await expectQuizRead(ada);
    await expectBriefRead(ada);
    await uploadFile(ada).expect(201);
    await handIn(ada).expect(200);
  });
});

describe("somebody who may edit the course, and is not on it", () => {
  it("previews its quiz and its brief, whatever order its lessons open in", async () => {
    await setCourse({ lessonsInOrder: true });
    await expectQuizRead(eve);
    await expectBriefRead(eve);

    await cleoTeaches();
    await expectQuizRead(cleo);
    await expectBriefRead(cleo);
  });

  it("is not an instructor who does not teach it", async () => {
    await expectQuizRefused(cleo, "NOT_ALLOWED");
    await expectBriefRefused(cleo, "NOT_ALLOWED");
    await expectUploadRefused(cleo, "NOT_ALLOWED");
    await expectHandInRefused(cleo, "NOT_ALLOWED");
  });
});

describe("somebody who may edit the course, and is on it too", () => {
  beforeEach(async () => {
    await join(cleo, eve);
    await setCourse({ lessonsInOrder: true });
  });

  it("reads the brief of a lesson still locked for them, to write it or mark", async () => {
    await cleoTeaches();
    await expectBriefRead(cleo);
    await expectBriefRead(eve);
  });

  it("waits like any learner to take the quiz, upload a file or hand work in", async () => {
    await cleoTeaches();
    for (const editor of [cleo, eve]) {
      await expectQuizRefused(editor, "LESSON_LOCKED");
      const start = await api()
        .post(`/api/v1/quizzes/${fixture.quizId}/attempts`)
        .set("Cookie", editor)
        .expect(422);
      expect(start.body.code).toBe("LESSON_LOCKED");
      await expectUploadRefused(editor, "LESSON_LOCKED");
      await expectHandInRefused(editor, "LESSON_LOCKED");
    }
  });

  it("is not an instructor taking a course they do not teach", async () => {
    await expectBriefRefused(cleo, "LESSON_LOCKED");
  });
});

describe("somebody marking the work", () => {
  it("reads the brief beside it, as its instructor or an administrator", async () => {
    await handIn(ada).expect(200);
    await cleoTeaches();

    for (const marker of [cleo, eve]) {
      const queue = await api()
        .get("/api/v1/assignments/grading-queue")
        .set("Cookie", marker)
        .expect(200);
      expect(queue.body.items).toHaveLength(1);
      expect(queue.body.items[0].assignmentId).toBe(assignmentId);
      await expectBriefRead(marker);
    }
  });
});
