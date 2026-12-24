import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import {
  AdminDashboardSchema,
  CourseCompletionRowSchema,
  GradingQueueItemSchema,
  LearnerProgressRowSchema,
  newBlock,
} from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import {
  VIDEO_BLOCK_ID,
  buildLearningFixture,
  type LearningFixture,
} from "../test/learning-fixture.js";

/**
 * The Medium findings of the QA run on 2026-11-25 (docs/QA-virgo-2026-11-25.md),
 * each against the behaviour that was wrong. DECISIONS 236–245.
 */

let app: INestApplication;
let fixture: LearningFixture;
let ada: string;
let eve: string;
let adaId: string;
let eveId: string;
let sectionId: string;
let templateId: string;
let enrollmentId: string;

const QUIZ_TITLE = "Fixture quiz";

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  const at = <T extends request.Test>(test: T) =>
    test.set("X-Forwarded-For", ip).set("Host", fixture.host);
  return {
    get: (url: string) => at(agent.get(url)),
    post: (url: string) => at(agent.post(url)),
    patch: (url: string) => at(agent.patch(url)),
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

async function finishTheCourse(cookie: string, enrolment: string): Promise<void> {
  // Opened long enough ago to have been read and watched. DECISIONS 268.
  await fixture.openedAgo(enrolment, fixture.textUnitId);
  await fixture.openedAgo(enrolment, fixture.videoUnitId);
  await api()
    .post("/api/v1/progress/complete")
    .set("Cookie", cookie)
    .send({ enrollmentId: enrolment, unitId: fixture.textUnitId, completed: true })
    .expect(200);
  await api()
    .post("/api/v1/progress/complete")
    .set("Cookie", cookie)
    .send({
      enrollmentId: enrolment,
      unitId: fixture.videoUnitId,
      blockId: VIDEO_BLOCK_ID,
      completed: true,
      positionSeconds: 100,
      watchedSeconds: 100,
    })
    .expect(200);
  const attempt = await api()
    .post(`/api/v1/quizzes/${fixture.quizId}/attempts`)
    .set("Cookie", cookie)
    .expect(201);
  await api()
    .post(`/api/v1/quizzes/attempts/${attempt.body.id as string}/submit`)
    .set("Cookie", cookie)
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

async function addLesson(type: "TEXT" | "ASSIGNMENT", title: string): Promise<string> {
  const response = await api()
    .post("/api/v1/units")
    .set("Cookie", eve)
    .send({ sectionId, title, type })
    .expect(201);
  const units = (response.body.sections as { units: { id: string; title: string }[] }[])
    .flatMap((section) => section.units)
    .filter((unit) => unit.title === title);
  return units.at(-1)!.id;
}

async function blockingFor(unitId: string): Promise<boolean> {
  const check = await api()
    .get(`/api/v1/courses/id/${fixture.courseId}/publish-check`)
    .set("Cookie", eve)
    .expect(200);
  return (check.body.issues as { unitId: string | null; blocking: boolean }[]).some(
    (issue) => issue.unitId === unitId && issue.blocking,
  );
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  ada = await signIn(fixture.learnerEmail);
  eve = await signIn(fixture.adminEmail);

  const [adaRow, eveRow, section] = await Promise.all([
    fixture.owner.user.findFirstOrThrow({ where: { email: fixture.learnerEmail } }),
    fixture.owner.user.findFirstOrThrow({ where: { email: fixture.adminEmail } }),
    fixture.owner.section.findFirstOrThrow({ where: { courseId: fixture.courseId } }),
  ]);
  adaId = adaRow.id;
  eveId = eveRow.id;
  sectionId = section.id;

  const template = await fixture.owner.certificateTemplate.create({
    data: { tenantId: fixture.tenantId, name: "Fixture certificate", fields: [] },
  });
  templateId = template.id;
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(async () => {
  const owner = fixture.owner;
  await owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });
  await owner.quizAttempt.deleteMany({ where: { quizId: fixture.quizId } });
  await owner.pointsEvent.deleteMany({ where: { tenantId: fixture.tenantId } });
  await owner.certificate.deleteMany({ where: { tenantId: fixture.tenantId } });
  await owner.activityEvent.deleteMany({ where: { tenantId: fixture.tenantId } });
  await owner.learningPath.deleteMany({ where: { tenantId: fixture.tenantId } });
  await owner.unit.deleteMany({
    where: {
      sectionId,
      id: { notIn: [fixture.textUnitId, fixture.videoUnitId, fixture.quizUnitId] },
    },
  });
  await owner.unit.update({
    where: { id: fixture.quizUnitId },
    data: { title: QUIZ_TITLE },
  });
  await owner.quiz.update({ where: { id: fixture.quizId }, data: { title: QUIZ_TITLE } });

  const response = await api()
    .post(`/api/v1/enrollments/self/${fixture.courseId}`)
    .set("Cookie", ada)
    .expect(200);
  enrollmentId = response.body.enrollment.id as string;
});

describe("#8 a quiz and its lesson", () => {
  it("share one title, whichever is renamed", async () => {
    const authored = await api()
      .get(`/api/v1/quizzes/${fixture.quizId}/author`)
      .set("Cookie", eve)
      .expect(200);
    const quiz = authored.body as Record<string, unknown> & { id: string };

    await api()
      .post("/api/v1/quizzes/save")
      .set("Cookie", eve)
      .send({
        quizId: quiz.id,
        title: "Renamed in the quiz editor",
        passMark: quiz.passMark,
        timeLimitSeconds: quiz.timeLimitSeconds,
        attemptsAllowed: quiz.attemptsAllowed,
        shuffleQuestions: quiz.shuffleQuestions,
        feedbackMode: quiz.feedbackMode,
        questions: quiz.questions,
      })
      .expect(200);
    const unit = await fixture.owner.unit.findUniqueOrThrow({
      where: { id: fixture.quizUnitId },
    });
    expect(unit.title).toBe("Renamed in the quiz editor");

    await api()
      .patch(`/api/v1/units/${fixture.quizUnitId}`)
      .set("Cookie", eve)
      .send({ title: "Renamed in the outline" })
      .expect(200);
    const saved = await fixture.owner.quiz.findUniqueOrThrow({
      where: { id: fixture.quizId },
    });
    expect(saved.title).toBe("Renamed in the outline");
  });
});

describe("#4 starter words", () => {
  it("keep a reading unfinished when text was typed after them", async () => {
    const lesson = await addLesson("TEXT", "Typed after the stand-in");
    const row = await fixture.owner.unit.findUniqueOrThrow({ where: { id: lesson } });
    const blockId = (row.content as { blocks: { id: string }[] }).blocks[0]!.id;

    const save = (html: string) =>
      api()
        .patch(`/api/v1/units/${lesson}`)
        .set("Cookie", eve)
        .send({
          content: {
            type: "PAGE",
            blocks: [{ id: blockId, kind: "TEXT", style: "PLAIN", html }],
          },
        })
        .expect(200);

    await save("<p>Write this lesson. Bend your knees.</p>");
    expect(await blockingFor(lesson)).toBe(true);

    await save("<p>Bend your knees.</p>");
    expect(await blockingFor(lesson)).toBe(false);
  });

  it("keep a practice question unfinished until they are replaced", async () => {
    const lesson = await addLesson("TEXT", "With a question");
    const question = newBlock("QUESTION", "b_meds_q");
    await api()
      .patch(`/api/v1/units/${lesson}`)
      .set("Cookie", eve)
      .send({
        content: {
          type: "PAGE",
          blocks: [
            { id: "b_meds_t", kind: "TEXT", style: "PLAIN", html: "<p>Read this.</p>" },
            question,
          ],
        },
      })
      .expect(200);

    expect(await blockingFor(lesson)).toBe(true);
  });
});

describe("#19 #24 who counts, and #19 what happened", () => {
  it("counts an administrator who is on a course, everywhere", async () => {
    await api()
      .post(`/api/v1/enrollments/self/${fixture.courseId}`)
      .set("Cookie", eve)
      .expect(200);

    const dashboard = AdminDashboardSchema.parse(
      (await api().get("/api/v1/reports/dashboard").set("Cookie", eve).expect(200)).body,
    );
    expect(dashboard.totalLearners).toBe(2);

    const people = (
      await api()
        .get("/api/v1/reports/learner-progress?range=30d")
        .set("Cookie", eve)
        .expect(200)
    ).body as unknown[];
    const ids = people.map((row) => LearnerProgressRowSchema.parse(row).user.id);
    expect(ids).toContain(eveId);
    expect(ids).toContain(adaId);
  });

  it("lists enrolling, a quiz result and finishing in the feed", async () => {
    await finishTheCourse(ada, enrollmentId);

    const dashboard = AdminDashboardSchema.parse(
      (await api().get("/api/v1/reports/dashboard").set("Cookie", eve).expect(200)).body,
    );
    const lines = dashboard.recentActivity.map((event) => event.summary);
    expect(lines).toContain("enrolled on Fixture Course");
    expect(lines).toContain(`passed ${QUIZ_TITLE}`);
    expect(lines).toContain("completed Fixture Course");
  });
});

describe("#22 the course report's time", () => {
  it("is the course's length, and real days to finish", async () => {
    const before = (
      await api()
        .get("/api/v1/reports/course-completion?range=30d")
        .set("Cookie", eve)
        .expect(200)
    ).body as unknown[];
    const row = before
      .map((entry) => CourseCompletionRowSchema.parse(entry))
      .find((entry) => entry.courseId === fixture.courseId)!;
    const course = await fixture.owner.course.findUniqueOrThrow({
      where: { id: fixture.courseId },
    });
    expect(row.lengthMinutes).toBe(course.estimatedMinutes);
    expect(row.medianDaysToFinish).toBeNull();

    await finishTheCourse(ada, enrollmentId);

    const after = (
      await api()
        .get("/api/v1/reports/course-completion?range=30d")
        .set("Cookie", eve)
        .expect(200)
    ).body as unknown[];
    const finished = after
      .map((entry) => CourseCompletionRowSchema.parse(entry))
      .find((entry) => entry.courseId === fixture.courseId)!;
    expect(finished.medianDaysToFinish).toBe(0);
  });
});

describe("#27 a path's certificate", () => {
  async function savePath(): Promise<string> {
    const response = await api()
      .post("/api/v1/paths")
      .set("Cookie", eve)
      .send({
        pathId: null,
        title: "Fixture path",
        description: "",
        courseIds: [fixture.courseId],
        enforceOrder: true,
        certificateTemplateId: templateId,
      })
      .expect((res) => {
        expect([200, 201]).toContain(res.status);
      });
    return response.body.id as string;
  }

  it("is issued when its last course is finished", async () => {
    const pathId = await savePath();
    expect(await fixture.owner.certificate.count({ where: { pathId } })).toBe(0);

    await finishTheCourse(ada, enrollmentId);

    const held = await fixture.owner.certificate.findMany({ where: { pathId } });
    expect(held.map((row) => row.userId)).toEqual([adaId]);
    expect(held[0]!.title).toBe("Fixture path");
  });

  it("is issued to people who already finished, when the path is saved", async () => {
    await finishTheCourse(ada, enrollmentId);

    const pathId = await savePath();

    expect(
      await fixture.owner.certificate.count({ where: { pathId, userId: adaId } }),
    ).toBe(1);
  });
});

describe("#20 the marking queue", () => {
  it("says which course and lesson each hand-in is for", async () => {
    const lesson = await addLesson("ASSIGNMENT", "Report a near miss");
    await api()
      .patch(`/api/v1/units/${lesson}/assignment`)
      .set("Cookie", eve)
      .send({
        instructions: "Describe one near miss.",
        allowText: true,
        allowFiles: false,
        acceptedFileTypes: [],
        maxFileSizeBytes: 1024 * 1024,
      })
      .expect(200);
    const assignment = await fixture.owner.assignment.findUniqueOrThrow({
      where: { unitId: lesson },
    });

    await api()
      .post("/api/v1/assignments/submit")
      .set("Cookie", ada)
      .send({ assignmentId: assignment.id, text: "A box by the fire exit.", fileIds: [] })
      .expect(200);

    const queue = await api()
      .get("/api/v1/assignments/grading-queue")
      .set("Cookie", eve)
      .expect(200);
    const row = GradingQueueItemSchema.parse(
      (queue.body.items as unknown[]).find(
        (item) => (item as { assignmentId: string }).assignmentId === assignment.id,
      ),
    );
    expect(row.assignmentTitle).toBe("Report a near miss");
    expect(row.courseTitle).toBe("Fixture Course");
  });
});
