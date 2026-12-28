import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { CourseOutlineSchema, PlayerUnitSchema } from "@corelearn/contracts";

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
 * A course whose lessons open in order (DECISIONS 267): each waits for the
 * ones before it, and that is the server's rule, not just the player's. The
 * fixture course is read, watch, quiz — so with the setting on, only "Read
 * this" is open to start with.
 */

let app: INestApplication;
let fixture: LearningFixture;
let ada: string;
let eve: string;
let enrollmentId: string;

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    get: (url: string) =>
      agent.get(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
    post: (url: string) =>
      agent.post(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
    patch: (url: string) =>
      agent.patch(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

const playerUnit = async (unitId: string, cookie = ada) =>
  PlayerUnitSchema.parse(
    (
      await api()
        .get(`/api/v1/progress/course/${fixture.courseSlug}/unit/${unitId}`)
        .set("Cookie", cookie)
        .expect(200)
    ).body,
  );

const outlineStatuses = async () => {
  const outline = CourseOutlineSchema.parse(
    (
      await api()
        .get(`/api/v1/courses/id/${fixture.courseId}/outline`)
        .set("Cookie", ada)
        .expect(200)
    ).body,
  );
  return outline.sections.flatMap((section) => section.units.map((unit) => unit.status));
};

async function finishReading(): Promise<void> {
  await fixture.openedAgo(enrollmentId, fixture.textUnitId);
  await api()
    .post("/api/v1/progress/complete")
    .set("Cookie", ada)
    .send({ enrollmentId, unitId: fixture.textUnitId, completed: true })
    .expect(200);
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  ada = await signIn(fixture.learnerEmail);
  eve = await signIn(fixture.adminEmail);
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(async () => {
  await fixture.owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });
  await fixture.owner.quizAttempt.deleteMany({ where: { quizId: fixture.quizId } });
  await fixture.owner.course.update({
    where: { id: fixture.courseId },
    data: { lessonsInOrder: true },
  });

  const response = await api()
    .post(`/api/v1/enrollments/self/${fixture.courseId}`)
    .set("Cookie", ada)
    .expect(200);
  enrollmentId = response.body.enrollment.id;
});

describe("the setting", () => {
  it("is off for a course until an author turns it on, and saved from the builder", async () => {
    await fixture.owner.course.update({
      where: { id: fixture.courseId },
      data: { lessonsInOrder: false },
    });
    const before = await api()
      .get(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", eve)
      .expect(200);
    expect(before.body.lessonsInOrder).toBe(false);

    const saved = await api()
      .patch(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", eve)
      .send({ lessonsInOrder: true })
      .expect(200);
    expect(saved.body.lessonsInOrder).toBe(true);
  });

  it("locks nothing when it is off", async () => {
    await fixture.owner.course.update({
      where: { id: fixture.courseId },
      data: { lessonsInOrder: false },
    });
    expect(await outlineStatuses()).toEqual([
      "not-started",
      "not-started",
      "not-started",
    ]);
    expect((await playerUnit(fixture.quizUnitId)).unit.isLocked).toBe(false);
  });
});

describe("a learner on the course", () => {
  it("sees every lesson after the first unfinished one locked", async () => {
    expect(await outlineStatuses()).toEqual(["not-started", "locked", "locked"]);

    const first = await playerUnit(fixture.textUnitId);
    expect(first.unit.isLocked).toBe(false);
    expect(first.nextUnitLocked).toBe(true);
  });

  it("is not sent a locked lesson's content, only what to finish first", async () => {
    const locked = await playerUnit(fixture.videoUnitId);

    expect(locked.unit.isLocked).toBe(true);
    expect(locked.unit.content).toBeNull();
    expect(locked.unlockAfter).toEqual({
      unitId: fixture.textUnitId,
      title: "Read this",
    });
  });

  it("marks the lesson locked in the course detail as well", async () => {
    const detail = await api()
      .get(`/api/v1/courses/${fixture.courseSlug}`)
      .set("Cookie", ada)
      .expect(200);
    const units = (
      detail.body.sections as { units: { id: string; isLocked: boolean }[] }[]
    ).flatMap((section) => section.units);
    expect(units.map((unit) => unit.isLocked)).toEqual([false, true, true]);
  });

  it("cannot record progress on a locked lesson", async () => {
    const response = await api()
      .post("/api/v1/progress")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        positionSeconds: 30,
        watchedSeconds: 30,
      })
      .expect(422);

    expect(response.body.code).toBe("LESSON_LOCKED");
    expect(response.body.message).toContain('Finish "Read this" first');

    const row = await fixture.owner.unitProgress.findUnique({
      where: { enrollmentId_unitId: { enrollmentId, unitId: fixture.videoUnitId } },
    });
    expect(row).toBeNull();
  });

  it("cannot finish a locked lesson", async () => {
    await fixture.openedAgo(enrollmentId, fixture.videoUnitId);
    const response = await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        completed: true,
        watchedSeconds: 100,
      })
      .expect(422);

    expect(response.body.code).toBe("LESSON_LOCKED");
  });

  it("cannot open or start a locked lesson's quiz", async () => {
    const quiz = await api()
      .get(`/api/v1/quizzes/${fixture.quizId}/learner`)
      .set("Cookie", ada)
      .expect(422);
    expect(quiz.body.code).toBe("LESSON_LOCKED");

    const attempt = await api()
      .post(`/api/v1/quizzes/${fixture.quizId}/attempts`)
      .set("Cookie", ada)
      .expect(422);
    expect(attempt.body.code).toBe("LESSON_LOCKED");
  });

  it("opens the next lesson once the one before it is finished", async () => {
    await finishReading();

    expect(await outlineStatuses()).toEqual(["completed", "not-started", "locked"]);
    const video = await playerUnit(fixture.videoUnitId);
    expect(video.unit.isLocked).toBe(false);
    expect(video.unit.content?.type).toBe("PAGE");
    expect(video.nextUnitLocked).toBe(true);
  });

  it("keeps a finished lesson open, even behind one that is not", async () => {
    // As when an author puts a new lesson in front of ones somebody has done.
    await fixture.owner.unitProgress.create({
      data: {
        enrollmentId,
        unitId: fixture.videoUnitId,
        tenantId: fixture.tenantId,
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });

    expect(await outlineStatuses()).toEqual(["not-started", "completed", "locked"]);
    expect((await playerUnit(fixture.videoUnitId)).unit.isLocked).toBe(false);
  });

  it("opens everything again when the setting is switched off", async () => {
    await api()
      .patch(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", eve)
      .send({ lessonsInOrder: false })
      .expect(200);

    expect(await outlineStatuses()).toEqual([
      "not-started",
      "not-started",
      "not-started",
    ]);
  });
});

describe("somebody previewing", () => {
  it("sees every lesson open: an author is not a learner", async () => {
    // Eve builds courses and is not on this one.
    const quiz = await playerUnit(fixture.quizUnitId, eve);
    expect(quiz.unit.isLocked).toBe(false);
    expect(quiz.enrollment).toBeNull();
  });
});
