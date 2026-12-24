import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
 * The two category lists: the catalogue's, which a learner browses, and
 * every one in use, which the admin side filters and suggests from.
 *
 * In an organisation of its own, because proving a draft's category is
 * listed means making a draft, and the seed's course list is counted
 * elsewhere.
 */

let app: INestApplication;
let fixture: LearningFixture;
let admin: string;
let learner: string;

const DRAFT_ONLY = "Only on a draft";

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

  await api()
    .post("/api/v1/courses")
    .set("Cookie", admin)
    .send({ title: "Not ready yet", category: DRAFT_ONLY, templateId: null })
    .expect(201);
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

describe("course categories", () => {
  it("include a draft's category for the people who build courses", async () => {
    const response = await api()
      .get("/api/v1/courses/categories/all")
      .set("Cookie", admin)
      .expect(200);

    const categories = response.body as string[];
    expect(categories).toContain(DRAFT_ONLY);
    expect(categories).toEqual([...categories].sort());
  });

  it("leave a draft's category out of the catalogue's", async () => {
    const response = await api()
      .get("/api/v1/courses/categories")
      .set("Cookie", learner)
      .expect(200);

    expect(response.body).not.toContain(DRAFT_ONLY);
  });

  it("are not every category to a learner, who could learn of drafts from them", async () => {
    await api().get("/api/v1/courses/categories/all").set("Cookie", learner).expect(403);
  });
});
