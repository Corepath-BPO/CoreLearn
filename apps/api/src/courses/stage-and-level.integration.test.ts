import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import {
  type CourseDetail,
  type CourseSummary,
  type Paginated,
} from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * A course's stage and level: set when it is made or later, cleared with
 * null, filtered on in the admin list, and listed for the admin's filters and
 * suggestions — drafts included, and not to a learner. DECISIONS 272.
 *
 * In an organisation of its own, like the categories, because the lists are
 * of everything in use and the seed's courses are counted elsewhere.
 */

let app: INestApplication;
let fixture: LearningFixture;
let admin: string;
let learner: string;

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

async function create(body: Record<string, unknown>): Promise<CourseDetail> {
  const response = await api()
    .post("/api/v1/courses")
    .set("Cookie", admin)
    .send({ category: "Onboarding", templateId: null, ...body })
    .expect(201);
  return response.body as CourseDetail;
}

async function list(query: Record<string, string>): Promise<CourseSummary[]> {
  const response = await api()
    .get("/api/v1/courses")
    .query(query)
    .set("Cookie", admin)
    .expect(200);
  return (response.body as Paginated<CourseSummary>).items;
}

const titles = (rows: CourseSummary[]) => rows.map((row) => row.title);

let induction: CourseDetail;
let procedures: CourseDetail;

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  admin = await signIn(fixture.adminEmail);
  learner = await signIn(fixture.learnerEmail);

  induction = await create({
    title: "Induction and Orientation",
    stage: "  Entry ",
    level: "Probationary",
  });
  procedures = await create({
    title: "Operational Procedures",
    stage: "First 30 Days",
    level: "Probationary",
  });
});

afterAll(async () => {
  await fixture.cleanUp();
  await app.close();
});

describe("a course's stage and level", () => {
  it("are kept when the course is made, without the spaces around them", () => {
    expect(induction.stage).toBe("Entry");
    expect(induction.level).toBe("Probationary");
  });

  it("are none when the course is made without them", async () => {
    const course = await create({ title: "Nothing to say yet" });
    expect(course.stage).toBeNull();
    expect(course.level).toBeNull();
  });

  it("can be changed, and cleared with null", async () => {
    const course = await create({ title: "Changes its mind", stage: "Entry" });

    const changed = await api()
      .patch(`/api/v1/courses/id/${course.id}`)
      .set("Cookie", admin)
      .send({ stage: "First 90 Days", level: "Regular" })
      .expect(200);
    expect(changed.body).toMatchObject({ stage: "First 90 Days", level: "Regular" });

    const cleared = await api()
      .patch(`/api/v1/courses/id/${course.id}`)
      .set("Cookie", admin)
      .send({ stage: null })
      .expect(200);
    expect(cleared.body).toMatchObject({ stage: null, level: "Regular" });
  });

  it("refuse a blank one, which is what null is for", async () => {
    await api()
      .patch(`/api/v1/courses/id/${procedures.id}`)
      .set("Cookie", admin)
      .send({ stage: "   " })
      .expect(422);
  });

  it("are on the admin list's rows, which filter by them", async () => {
    const entry = await list({ stage: "Entry" });
    expect(titles(entry)).toEqual(["Induction and Orientation"]);
    expect(entry[0]).toMatchObject({ stage: "Entry", level: "Probationary" });

    const probationary = await list({ level: "Probationary" });
    expect(titles(probationary)).toEqual(
      expect.arrayContaining(["Induction and Orientation", "Operational Procedures"]),
    );
    // The fixture's own course has neither.
    expect(probationary.map((row) => row.id)).not.toContain(fixture.courseId);

    expect(titles(await list({ stage: "First 30 Days", level: "Probationary" }))).toEqual(
      ["Operational Procedures"],
    );
  });

  it("are listed for the people who build courses, drafts included and nothing blank", async () => {
    const response = await api()
      .get("/api/v1/courses/stages-and-levels")
      .set("Cookie", admin)
      .expect(200);

    const { stages, levels } = response.body as { stages: string[]; levels: string[] };
    // Every course made here is a draft.
    expect(stages).toEqual(expect.arrayContaining(["Entry", "First 30 Days"]));
    expect(levels).toEqual(expect.arrayContaining(["Probationary", "Regular"]));
    expect(stages).toEqual([...new Set(stages)].sort());
    expect(levels).toEqual([...new Set(levels)].sort());
  });

  it("are not listed to a learner, who could learn of drafts from them", async () => {
    await api()
      .get("/api/v1/courses/stages-and-levels")
      .set("Cookie", learner)
      .expect(403);
  });
});
