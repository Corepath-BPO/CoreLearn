import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { TEACHING_VIEW, VIEW_HEADER } from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * What an instructor sees: the courses they teach, and nothing of anybody
 * else's — and what an administrator sees after switching to the instructor
 * view, which is the same thing for the courses they teach. DECISIONS 216.
 *
 * The fixture's own course is taught by nobody, so it stands for "somebody
 * else's course" throughout.
 */

let app: INestApplication;
let fixture: LearningFixture;
let admin: string;
let cleo: string;
let dev: string;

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
    delete: (url: string) =>
      agent.delete(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

/** A course the signed-in person creates, and so teaches; published if asked. */
async function newCourse(cookie: string, title: string, published = false) {
  const response = await api()
    .post("/api/v1/courses")
    .set("Cookie", cookie)
    .send({ title, category: "Compliance", templateId: null })
    .expect(201);
  const id = response.body.id as string;
  if (published) {
    await fixture.owner.course.update({ where: { id }, data: { status: "PUBLISHED" } });
  }
  return id;
}

async function userId(email: string): Promise<string> {
  const user = await fixture.owner.user.findFirstOrThrow({
    where: { tenantId: fixture.tenantId, email },
    select: { id: true },
  });
  return user.id;
}

function titles(body: { items: { title: string }[] }): string[] {
  return body.items.map((item) => item.title).sort();
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  admin = await signIn(fixture.adminEmail);
  cleo = await signIn(fixture.instructorEmail);
  dev = await signIn(fixture.otherInstructorEmail);
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(async () => {
  await fixture.owner.learningPath.deleteMany({ where: { tenantId: fixture.tenantId } });
  await fixture.owner.course.deleteMany({
    where: { tenantId: fixture.tenantId, id: { not: fixture.courseId } },
  });
});

describe("the course list", () => {
  it("is the courses an instructor teaches, and every course for an administrator", async () => {
    await newCourse(cleo, "Cleo's Course");
    await newCourse(dev, "Dev's Course");
    await newCourse(admin, "Eve's Course");

    const list = (cookie: string, teaching = false) => {
      const call = api().get("/api/v1/courses").set("Cookie", cookie);
      return (teaching ? call.set(VIEW_HEADER, TEACHING_VIEW) : call).expect(200);
    };

    expect(titles((await list(cleo)).body)).toEqual(["Cleo's Course"]);
    expect(titles((await list(admin)).body)).toEqual([
      "Cleo's Course",
      "Dev's Course",
      "Eve's Course",
      "Fixture Course",
    ]);
    // Switched to the instructor view, an administrator sees what they teach.
    expect(titles((await list(admin, true)).body)).toEqual(["Eve's Course"]);
  });
});

describe("who teaches a course", () => {
  it("is set by an administrator, and the course is then the instructor's", async () => {
    const devs = await newCourse(dev, "Dev's Course");
    const cleoId = await userId(fixture.instructorEmail);

    await api()
      .patch(`/api/v1/courses/id/${devs}`)
      .set("Cookie", admin)
      .send({ instructorIds: [cleoId] })
      .expect(200);

    const theirs = await api().get("/api/v1/courses").set("Cookie", cleo).expect(200);
    expect(titles(theirs.body)).toEqual(["Dev's Course"]);
    // Dev is no longer on it, so it has left his list.
    const his = await api().get("/api/v1/courses").set("Cookie", dev).expect(200);
    expect(titles(his.body)).toEqual([]);
  });

  it("is not an instructor's to change, even on their own course", async () => {
    const cleos = await newCourse(cleo, "Cleo's Course");

    await api()
      .patch(`/api/v1/courses/id/${cleos}`)
      .set("Cookie", cleo)
      .send({ instructorIds: [await userId(fixture.otherInstructorEmail)] })
      .expect(403);
  });

  it("is only ever somebody who can teach", async () => {
    const eves = await newCourse(admin, "Eve's Course");

    const response = await api()
      .patch(`/api/v1/courses/id/${eves}`)
      .set("Cookie", admin)
      .send({ instructorIds: [await userId(fixture.learnerEmail)] })
      .expect(422);
    expect(response.body.fieldErrors.instructorIds).toBeDefined();
  });
});

describe("the dashboard", () => {
  it("shows an instructor the cards about their courses, opening their area", async () => {
    const response = await api()
      .get("/api/v1/reports/dashboard")
      .set("Cookie", cleo)
      .expect(200);

    const actions = response.body.actions as { kind: string; href: string }[];
    expect(actions.map((action) => action.kind)).toEqual([
      "OVERDUE_LEARNERS",
      "SUBMISSIONS_TO_GRADE",
      "DRAFT_COURSES",
    ]);
    expect(actions.every((action) => action.href.startsWith("/teach/"))).toBe(true);
    expect(response.body.setupChecklist).toBeNull();
  });
});

describe("reports and enrolments", () => {
  it("count only the people on an instructor's courses", async () => {
    const cleos = await newCourse(cleo, "Cleo's Course", true);
    const ada = await userId(fixture.learnerEmail);
    const bo = await userId(fixture.otherLearnerEmail);
    const enrolment = (who: string, courseId: string) => ({
      tenantId: fixture.tenantId,
      userId: who,
      courseId,
      source: "MANUAL" as const,
      status: "IN_PROGRESS" as const,
      progressPercent: 0,
      minutesRemaining: 0,
      unitsRemaining: 0,
    });
    await fixture.owner.enrollment.createMany({
      data: [enrolment(ada, cleos), enrolment(bo, fixture.courseId)],
    });

    const progress = await api()
      .get("/api/v1/reports/learner-progress?range=30d")
      .set("Cookie", cleo)
      .expect(200);
    const rows = progress.body as { user: { id: string }; assigned: number }[];
    expect(rows.map((row) => row.user.id)).toEqual([ada]);
    expect(rows[0]?.assigned).toBe(1);

    const enrolments = await api()
      .get("/api/v1/enrollments")
      .set("Cookie", cleo)
      .expect(200);
    expect(
      (enrolments.body.items as { courseId: string }[]).map((row) => row.courseId),
    ).toEqual([cleos]);
  });

  it("lets an instructor enrol people on their own course, and not on anybody else's", async () => {
    const cleos = await newCourse(cleo, "Cleo's Course", true);
    const ada = await userId(fixture.learnerEmail);
    const request = (courseId: string) => ({
      courseIds: [courseId],
      pathIds: [],
      userIds: [ada],
      groupIds: [],
      dueAt: null,
    });

    await api()
      .post("/api/v1/enrollments")
      .set("Cookie", cleo)
      .send(request(fixture.courseId))
      .expect(403);

    const created = await api()
      .post("/api/v1/enrollments")
      .set("Cookie", cleo)
      .send(request(cleos))
      .expect(201);
    expect(created.body.created).toBe(1);
  });
});

describe("learning paths", () => {
  it("are an instructor's own to make, from the courses they teach", async () => {
    const cleos = await newCourse(cleo, "Cleo's Course");
    const path = (courseIds: string[], pathId: string | null = null) => ({
      pathId,
      title: "Cleo's Path",
      description: "",
      courseIds,
      enforceOrder: false,
      certificateTemplateId: null,
    });

    await api()
      .post("/api/v1/paths")
      .set("Cookie", cleo)
      .send(path([fixture.courseId]))
      .expect(403);

    const saved = await api()
      .post("/api/v1/paths")
      .set("Cookie", cleo)
      .send(path([cleos]))
      .expect(200);

    const row = await fixture.owner.learningPath.findUniqueOrThrow({
      where: { id: saved.body.id as string },
      select: { createdById: true },
    });
    expect(row.createdById).toBe(await userId(fixture.instructorEmail));

    // Another instructor can neither change it nor delete it.
    await api()
      .post("/api/v1/paths")
      .set("Cookie", dev)
      .send(path([], saved.body.id as string))
      .expect(403);
    await api()
      .delete(`/api/v1/paths/id/${saved.body.id as string}`)
      .set("Cookie", dev)
      .expect(403);
  });

  it("list as the instructor's own from their area, and in full anywhere else", async () => {
    const cleos = await newCourse(cleo, "Cleo's Course");
    for (const [cookie, title, courseIds] of [
      [cleo, "Cleo's Path", [cleos]],
      [admin, "Eve's Path", [fixture.courseId]],
    ] as const) {
      await api()
        .post("/api/v1/paths")
        .set("Cookie", cookie)
        .send({
          pathId: null,
          title,
          description: "",
          courseIds,
          enforceOrder: false,
          certificateTemplateId: null,
        })
        .expect(200);
    }

    const names = (body: { title: string }[]) => body.map((path) => path.title).sort();

    const teaching = await api()
      .get("/api/v1/paths")
      .set("Cookie", cleo)
      .set(VIEW_HEADER, TEACHING_VIEW)
      .expect(200);
    expect(names(teaching.body)).toEqual(["Cleo's Path"]);

    // The list learners browse is everybody's, instructors browsing included.
    const browsing = await api().get("/api/v1/paths").set("Cookie", cleo).expect(200);
    expect(names(browsing.body)).toEqual(["Cleo's Path", "Eve's Path"]);
  });
});
