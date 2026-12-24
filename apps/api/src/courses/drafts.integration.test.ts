import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { LearnerHomeSchema } from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * A draft is for the people building it. It could be assigned, and then sat on
 * the learner's home page — and was announced to them by email — before it was
 * published. See docs/DECISIONS.md 204.
 */

let app: INestApplication;
let fixture: LearningFixture;
let admin: string;
let learner: string;
let draft: { id: string; slug: string };
let learnerId: string;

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

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  admin = await signIn(fixture.adminEmail);
  learner = await signIn(fixture.learnerEmail);

  draft = (
    await api()
      .post("/api/v1/courses")
      .set("Cookie", admin)
      .send({ title: "Not ready yet", category: "Testing", templateId: null })
      .expect(201)
  ).body as { id: string; slug: string };

  learnerId = (
    await fixture.owner.user.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, email: fixture.learnerEmail },
      select: { id: true },
    })
  ).id;
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

describe("a draft course", () => {
  it("cannot have anybody enrolled on it", async () => {
    const response = await api()
      .post("/api/v1/enrollments")
      .set("Cookie", admin)
      .send({
        courseIds: [draft.id],
        pathIds: [],
        userIds: [learnerId],
        groupIds: [],
        dueAt: null,
      })
      .expect(422);
    expect(response.body.message).toContain("published");

    const enrolled = await fixture.owner.enrollment.count({
      where: { courseId: draft.id },
    });
    expect(enrolled).toBe(0);
  });

  it("is not on the home page of somebody enrolled on it before that was refused", async () => {
    await fixture.owner.enrollment.create({
      data: {
        tenantId: fixture.tenantId,
        userId: learnerId,
        courseId: draft.id,
        source: "MANUAL",
        status: "IN_PROGRESS",
        progressPercent: 0,
        minutesRemaining: 0,
        unitsRemaining: 0,
      },
    });

    const home = LearnerHomeSchema.parse(
      (await api().get("/api/v1/me/home").set("Cookie", learner).expect(200)).body,
    );
    const shown = [
      home.continueLearning?.course.id,
      ...home.inProgress.map((row) => row.course.id),
      ...home.dueSoon.map((row) => row.course.id),
    ];
    expect(shown).not.toContain(draft.id);

    const learning = await api()
      .get("/api/v1/me/learning")
      .set("Cookie", learner)
      .expect(200);
    expect(
      (learning.body.items as { course: { id: string } }[]).map((row) => row.course.id),
    ).not.toContain(draft.id);
  });

  it("has a course page for the people building it, and nobody else", async () => {
    await api().get(`/api/v1/courses/${draft.slug}`).set("Cookie", learner).expect(404);
    await api().get(`/api/v1/courses/${draft.slug}`).set("Cookie", admin).expect(200);
  });
});
