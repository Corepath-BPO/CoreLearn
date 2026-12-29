import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { CourseDetailSchema, WITHHELD_PAGE_TEXT } from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * The course detail, as a learner gets it (DECISIONS 315). A lesson that has
 * not opened yet (267), and every lesson of an assigned-only course the
 * learner is not on, keep their titles and places but not their content.
 * Somebody who builds courses, previewing, still gets all of it.
 *
 * The fixture course is read, watch, quiz; with lessons in order, only
 * "Read this" is open to start with.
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
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

async function detail(cookie: string) {
  const response = await api()
    .get(`/api/v1/courses/${fixture.courseSlug}`)
    .set("Cookie", cookie)
    .expect(200);
  const course = CourseDetailSchema.parse(response.body);
  const units = course.sections.flatMap((section) => section.units);
  const unit = (id: string) => units.find((candidate) => candidate.id === id)!;
  return { units, unit, raw: JSON.stringify(response.body) };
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
  await fixture.owner.course.update({
    where: { id: fixture.courseId },
    data: { lessonsInOrder: true, status: "PUBLISHED", visibility: "CATALOG" },
  });
  const response = await api()
    .post(`/api/v1/enrollments/self/${fixture.courseId}`)
    .set("Cookie", ada)
    .expect(200);
  enrollmentId = response.body.enrollment.id;
});

describe("a lesson that has not opened yet", () => {
  it("comes without its content, marked locked", async () => {
    const { unit, raw } = await detail(ada);

    expect(unit(fixture.textUnitId).isLocked).toBe(false);
    expect(unit(fixture.textUnitId).content).toMatchObject({ type: "PAGE" });
    expect(JSON.stringify(unit(fixture.textUnitId).content)).toContain("Words.");

    const video = unit(fixture.videoUnitId);
    expect(video.isLocked).toBe(true);
    expect(video.title).toBe("Watch this");
    expect(video.content).toEqual({
      type: "PAGE",
      blocks: [{ id: "withheld", kind: "TEXT", style: "NOTE", html: WITHHELD_PAGE_TEXT }],
    });
    // Nowhere in the response: not the playback address, not the block.
    expect(raw).not.toContain("stream.m3u8");
    expect(raw).not.toContain('"kind":"VIDEO"');

    // A quiz keeps its id, which its own routes check the lock against.
    expect(unit(fixture.quizUnitId).isLocked).toBe(true);
    expect(unit(fixture.quizUnitId).content).toEqual({
      type: "QUIZ",
      quizId: fixture.quizId,
    });
  });

  it("comes with its content once the one before it is finished", async () => {
    await fixture.owner.unitProgress.create({
      data: {
        enrollmentId,
        unitId: fixture.textUnitId,
        tenantId: fixture.tenantId,
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });

    const { unit, raw } = await detail(ada);
    expect(unit(fixture.videoUnitId).isLocked).toBe(false);
    expect(raw).toContain("stream.m3u8");
    expect(unit(fixture.quizUnitId).isLocked).toBe(true);
  });

  it("is all there with the setting off", async () => {
    await fixture.owner.course.update({
      where: { id: fixture.courseId },
      data: { lessonsInOrder: false },
    });
    const { units, raw } = await detail(ada);
    expect(units.every((unit) => !unit.isLocked)).toBe(true);
    expect(raw).toContain("stream.m3u8");
    expect(raw).not.toContain(WITHHELD_PAGE_TEXT);
  });
});

describe("an assigned-only course", () => {
  beforeEach(async () => {
    await fixture.owner.course.update({
      where: { id: fixture.courseId },
      data: { visibility: "ASSIGNED_ONLY", lessonsInOrder: false },
    });
  });

  it("shows a learner who is not on it the titles and none of the content", async () => {
    await fixture.owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });

    const { units, raw } = await detail(ada);
    expect(units.map((unit) => unit.title)).toEqual([
      "Read this",
      "Watch this",
      "Answer this",
    ]);
    expect(raw).not.toContain("Words.");
    expect(raw).not.toContain("stream.m3u8");
    // Not locked: nothing in it waits for anything. It is not theirs.
    expect(units.every((unit) => !unit.isLocked)).toBe(true);
  });

  it("shows a learner who is on it all of it", async () => {
    const { raw } = await detail(ada);
    expect(raw).toContain("Words.");
    expect(raw).toContain("stream.m3u8");
  });
});

describe("a catalogue course", () => {
  it("shows a learner who has not joined yet all of it, as before", async () => {
    await fixture.owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });
    await fixture.owner.course.update({
      where: { id: fixture.courseId },
      data: { lessonsInOrder: false },
    });
    const { raw } = await detail(ada);
    expect(raw).toContain("Words.");
    expect(raw).toContain("stream.m3u8");
  });
});

describe("somebody who builds courses", () => {
  it("previews all of it, by slug and by id, assigned-only and in order", async () => {
    await fixture.owner.course.update({
      where: { id: fixture.courseId },
      data: { visibility: "ASSIGNED_ONLY" },
    });

    const bySlug = await detail(eve);
    expect(bySlug.units.every((unit) => !unit.isLocked)).toBe(true);
    expect(bySlug.raw).toContain("stream.m3u8");
    expect(bySlug.raw).not.toContain(WITHHELD_PAGE_TEXT);

    const byId = await api()
      .get(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", eve)
      .expect(200);
    expect(JSON.stringify(byId.body)).toContain("stream.m3u8");
  });
});

describe("the other ways in", () => {
  it("refuses a learner the builder's copy by id", async () => {
    await api()
      .get(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", ada)
      .expect(403);
  });

  it("does not show a learner a draft by slug", async () => {
    await fixture.owner.course.update({
      where: { id: fixture.courseId },
      data: { status: "DRAFT" },
    });
    await api()
      .get(`/api/v1/courses/${fixture.courseSlug}`)
      .set("Cookie", ada)
      .expect(404);
  });
});
