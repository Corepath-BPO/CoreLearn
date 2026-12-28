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
 * QA finding #26: everything the enrolment wizard made said "manual", so an
 * enrolment that came through a group could not be told apart later.
 * DECISIONS 254.
 */

let app: INestApplication;
let fixture: LearningFixture;
let admin: string;
let adaId: string;
let bobId: string;
let groupId: string;
let pathId: string;

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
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

async function sourceOf(userId: string): Promise<string | undefined> {
  const row = await fixture.owner.enrollment.findFirst({
    where: { userId, courseId: fixture.courseId },
    select: { source: true },
  });
  return row?.source;
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  admin = await signIn(fixture.adminEmail);

  const [ada, bob] = await Promise.all([
    fixture.owner.user.findFirstOrThrow({ where: { email: fixture.learnerEmail } }),
    fixture.owner.user.findFirstOrThrow({ where: { email: fixture.otherLearnerEmail } }),
  ]);
  adaId = ada.id;
  bobId = bob.id;

  const group = await fixture.owner.group.create({
    data: { tenantId: fixture.tenantId, name: "New starters" },
  });
  groupId = group.id;
  await fixture.owner.groupMember.create({
    data: { tenantId: fixture.tenantId, groupId, userId: bobId },
  });

  const path = await fixture.owner.learningPath.create({
    data: {
      tenantId: fixture.tenantId,
      title: "Starter path",
      slug: "starter-path",
      enforceOrder: false,
    },
  });
  pathId = path.id;
  await fixture.owner.pathCourse.create({
    data: { tenantId: fixture.tenantId, pathId, courseId: fixture.courseId, order: 0 },
  });
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(async () => {
  await fixture.owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });
});

describe("how an enrolment from the wizard came about", () => {
  it("says group for somebody added through a group, manual for somebody picked", async () => {
    await api()
      .post("/api/v1/enrollments")
      .set("Cookie", admin)
      .send({
        courseIds: [fixture.courseId],
        pathIds: [],
        userIds: [adaId],
        groupIds: [groupId],
        dueAt: null,
      })
      .expect(201);

    expect(await sourceOf(adaId)).toBe("MANUAL");
    expect(await sourceOf(bobId)).toBe("GROUP");
  });

  it("says path for a course that came only with a path", async () => {
    await api()
      .post("/api/v1/enrollments")
      .set("Cookie", admin)
      .send({
        courseIds: [],
        pathIds: [pathId],
        userIds: [adaId],
        groupIds: [],
        dueAt: null,
      })
      .expect(201);

    expect(await sourceOf(adaId)).toBe("PATH");
  });

  it("says group when both a group and a path brought it", async () => {
    await api()
      .post("/api/v1/enrollments")
      .set("Cookie", admin)
      .send({
        courseIds: [],
        pathIds: [pathId],
        userIds: [],
        groupIds: [groupId],
        dueAt: null,
      })
      .expect(201);

    expect(await sourceOf(bobId)).toBe("GROUP");
  });
});
