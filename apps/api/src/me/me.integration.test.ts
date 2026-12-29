import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { LearnerHomeSchema, UserSchema } from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * The learner's own screens.
 *
 * Home is the one that matters: it answers "what should I do next" and has to
 * answer it in a single response, because a page that assembles itself from
 * six requests shows the learner an empty card, then a card, then a different
 * card.
 */

let app: INestApplication;
let fixture: LearningFixture;
let ada: string;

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

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();

  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email: fixture.learnerEmail, password: DEMO_PASSWORD })
    .expect(200);

  ada = sessionCookie(response.headers["set-cookie"]);
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(async () => {
  await fixture.owner.enrollment.deleteMany({ where: { tenantId: fixture.tenantId } });
});

describe("home, for somebody with nothing yet", () => {
  it("says so, so the welcome state is shown instead of an empty layout", async () => {
    const response = await api().get("/api/v1/me/home").set("Cookie", ada).expect(200);
    const home = LearnerHomeSchema.parse(response.body);

    expect(home.isNewLearner).toBe(true);
    expect(home.continueLearning).toBeNull();
    expect(home.inProgress).toEqual([]);
  });

  it("still recommends something to start", async () => {
    const response = await api().get("/api/v1/me/home").set("Cookie", ada).expect(200);
    expect(response.body.recommended.length).toBeGreaterThan(0);
  });
});

describe("home, once enrolled", () => {
  beforeEach(async () => {
    await api()
      .post(`/api/v1/enrollments/self/${fixture.courseId}`)
      .set("Cookie", ada)
      .expect(200);
  });

  it("is no longer the welcome state", async () => {
    const response = await api().get("/api/v1/me/home").set("Cookie", ada).expect(200);
    const home = LearnerHomeSchema.parse(response.body);

    // Enrolled on something untouched is not new — it is behind.
    expect(home.isNewLearner).toBe(false);
    expect(home.continueLearning).not.toBeNull();
    expect(home.continueLearning?.course.title).toBe("Fixture Course");
  });

  it("names the lesson the Continue card goes to", async () => {
    const response = await api().get("/api/v1/me/home").set("Cookie", ada).expect(200);
    expect(response.body.continueLearning.nextUnitTitle).toBe("Read this");
  });

  it("stops recommending a course once you are on it", async () => {
    const response = await api().get("/api/v1/me/home").set("Cookie", ada).expect(200);
    const titles = response.body.recommended.map((c: { title: string }) => c.title);
    expect(titles).not.toContain("Fixture Course");
  });

  it("carries the weekly goal and streak in the same response", async () => {
    // One request, not three. This is the assertion that would notice if
    // somebody split them for tidiness.
    const response = await api().get("/api/v1/me/home").set("Cookie", ada).expect(200);
    const home = LearnerHomeSchema.parse(response.body);

    expect(home.weeklyGoal.minutesGoal).toBe(5);
    expect(home.streak.history).toHaveLength(8);
    expect(home.streak.history.at(-1)?.state).toBe("upcoming");
    expect(home.streak.history.at(-2)?.state).toBe("current");
  });

  it("counts minutes towards the goal as units are finished", async () => {
    const before = await api().get("/api/v1/me/home").set("Cookie", ada).expect(200);
    expect(before.body.weeklyGoal.minutesDone).toBe(0);

    const enrollment = await fixture.owner.enrollment.findFirstOrThrow({
      where: { courseId: fixture.courseId },
      select: { id: true },
    });

    // Open long enough to have been read. DECISIONS 268.
    await fixture.openedAgo(enrollment.id, fixture.textUnitId);
    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({ enrollmentId: enrollment.id, unitId: fixture.textUnitId, completed: true })
      .expect(200);

    const after = await api().get("/api/v1/me/home").set("Cookie", ada).expect(200);

    /*
     * Five minutes, from the estimate on the unit that was finished — not
     * from a count of points events multiplied by fifteen, which is what
     * phase 1's mock did. The number now moves because somebody learned
     * something.
     */
    expect(after.body.weeklyGoal.minutesDone).toBe(5);
  });
});

/**
 * The order itself is `toDoList`, tested in the contracts. This is that the
 * service hands it the right rows, and nobody else's.
 */
describe("the To do list", () => {
  const DAY_MS = 86_400_000;
  const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);

  let learnerId: string;
  let otherLearnerId: string;
  let templateId: string;

  beforeAll(async () => {
    const idOf = async (email: string) =>
      (
        await fixture.owner.user.findFirstOrThrow({
          where: { tenantId: fixture.tenantId, email },
          select: { id: true },
        })
      ).id;
    learnerId = await idOf(fixture.learnerEmail);
    otherLearnerId = await idOf(fixture.otherLearnerEmail);
    const template = await fixture.owner.certificateTemplate.create({
      data: { tenantId: fixture.tenantId, name: "To do", fields: [] },
      select: { id: true },
    });
    templateId = template.id;
  });

  afterEach(async () => {
    await fixture.owner.certificate.deleteMany({ where: { tenantId: fixture.tenantId } });
    await fixture.owner.course.deleteMany({
      where: { tenantId: fixture.tenantId, slug: { startsWith: "todo-" } },
    });
  });

  /** A course with one lesson, and Ada (or somebody) on it. */
  async function enrolled(
    slug: string,
    enrolment: {
      status?: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE";
      dueAt?: Date | null;
      enrolledAt?: Date;
      userId?: string;
      draft?: boolean;
    } = {},
  ) {
    const status = enrolment.status ?? "NOT_STARTED";
    const course = await fixture.owner.course.create({
      data: {
        tenantId: fixture.tenantId,
        title: slug,
        slug: `todo-${slug}`,
        summary: "A course.",
        description: "A course.",
        category: "Fixture",
        status: enrolment.draft ? "DRAFT" : "PUBLISHED",
        visibility: "CATALOG",
        completionRule: "ALL_UNITS",
        estimatedMinutes: 5,
        unitCount: 1,
        sections: {
          create: { tenantId: fixture.tenantId, title: "Section", order: 0 },
        },
      },
      select: { id: true, sections: { select: { id: true } } },
    });
    const unit = await fixture.owner.unit.create({
      data: {
        tenantId: fixture.tenantId,
        sectionId: course.sections[0]!.id,
        title: "Lesson",
        order: 0,
        type: "TEXT",
        estimatedMinutes: 5,
        content: {
          type: "PAGE",
          blocks: [{ id: "b1", kind: "TEXT", style: "PLAIN", html: "<p>Words.</p>" }],
        },
        completionCriteria: { kind: "REACHED_END" },
      },
      select: { id: true },
    });
    const enrollment = await fixture.owner.enrollment.create({
      data: {
        tenantId: fixture.tenantId,
        userId: enrolment.userId ?? learnerId,
        courseId: course.id,
        source: "MANUAL",
        status,
        progressPercent: status === "COMPLETED" ? 100 : 0,
        minutesRemaining: status === "COMPLETED" ? 0 : 5,
        unitsRemaining: status === "COMPLETED" ? 0 : 1,
        dueAt: enrolment.dueAt ?? null,
        enrolledAt: enrolment.enrolledAt ?? inDays(-10),
        completedAt: status === "COMPLETED" ? inDays(-340) : null,
      },
      select: { id: true },
    });
    return { courseId: course.id, unitId: unit.id, enrollmentId: enrollment.id };
  }

  let codes = 0;
  const certificate = (
    courseId: string,
    data: {
      expiresAt: Date | null;
      issuedAt?: Date;
      revokedAt?: Date;
      userId?: string;
    },
  ) =>
    fixture.owner.certificate.create({
      data: {
        tenantId: fixture.tenantId,
        userId: data.userId ?? learnerId,
        courseId,
        templateId,
        title: "A course",
        learnerName: "Ada Fixture",
        verificationCode: `TODO-${String(Date.now())}-${String(codes++)}`,
        issuedAt: data.issuedAt ?? inDays(-340),
        expiresAt: data.expiresAt,
        revokedAt: data.revokedAt ?? null,
      },
    });

  const todo = async () => {
    const response = await api().get("/api/v1/me/home").set("Cookie", ada).expect(200);
    return LearnerHomeSchema.parse(response.body).todo;
  };

  const open = (row: { enrollmentId: string; unitId: string }) =>
    api()
      .post("/api/v1/progress")
      .set("Cookie", ada)
      .send({ enrollmentId: row.enrollmentId, unitId: row.unitId })
      .expect(200);

  it("is overdue, due soonest, to renew, started, then not started", async () => {
    // Made in the wrong order, so the order is not just the rows'.
    await enrolled("not-started");
    const first = await enrolled("opened-first");
    // Assigned before the other, so only when it was opened puts it first.
    const last = await enrolled("opened-last", { enrolledAt: inDays(-20) });
    await enrolled("due-later", { dueAt: inDays(20) });
    const renew = await enrolled("renew", { status: "COMPLETED", dueAt: inDays(-300) });
    await certificate(renew.courseId, { expiresAt: inDays(12) });
    await enrolled("due-soonest", { dueAt: inDays(2) });
    // Late, but the daily job has not marked it yet.
    await enrolled("late", { dueAt: inDays(-1) });
    await enrolled("latest", { status: "OVERDUE", dueAt: inDays(-6) });
    await open(first);
    await open(last);

    const rows = await todo();

    expect(rows.map((row) => [row.course.title, row.nextAction])).toEqual([
      ["latest", "START"],
      ["late", "START"],
      ["due-soonest", "START"],
      ["due-later", "START"],
      ["renew", "RENEW"],
      ["opened-last", "RESUME"],
      ["opened-first", "RESUME"],
      ["not-started", "START"],
    ]);
    expect(new Set(rows.map((row) => row.kind))).toEqual(new Set(["COURSE"]));
  });

  it("goes to the next lesson, and nowhere in a finished course", async () => {
    const started = await enrolled("started", { dueAt: inDays(1) });
    const renew = await enrolled("renew", { status: "COMPLETED" });
    await fixture.owner.unitProgress.create({
      data: {
        enrollmentId: renew.enrollmentId,
        unitId: renew.unitId,
        tenantId: fixture.tenantId,
        status: "COMPLETED",
        completedAt: inDays(-340),
      },
    });
    const expiresAt = inDays(12);
    await certificate(renew.courseId, { expiresAt });

    const rows = await todo();
    expect(rows[0]).toMatchObject({ nextUnitId: started.unitId, renewBy: null });
    expect(rows[1]).toMatchObject({
      nextUnitId: null,
      nextAction: "RENEW",
      renewBy: expiresAt.toISOString(),
    });
  });

  it("goes to the quiz when every lesson is done and it is not passed", async () => {
    // The fixture course wants its quiz passed as well as every lesson done, so
    // this one is held at 99%.
    const enrollment = await fixture.owner.enrollment.create({
      data: {
        tenantId: fixture.tenantId,
        userId: learnerId,
        courseId: fixture.courseId,
        source: "MANUAL",
        status: "IN_PROGRESS",
        progressPercent: 99,
        minutesRemaining: 0,
        unitsRemaining: 0,
        unitProgress: {
          create: [fixture.textUnitId, fixture.videoUnitId, fixture.quizUnitId].map(
            (unitId) => ({
              unitId,
              tenantId: fixture.tenantId,
              status: "COMPLETED" as const,
              completedAt: inDays(-1),
            }),
          ),
        },
      },
      select: { id: true },
    });
    const attempt = (userId: string) =>
      fixture.owner.quizAttempt.create({
        data: {
          tenantId: fixture.tenantId,
          quizId: fixture.quizId,
          userId,
          attemptNumber: 1,
          score: 100,
          awaitingMarking: false,
          passed: true,
          answers: [],
          results: [],
        },
      });

    // Somebody else having passed it changes nothing for Ada.
    await attempt(otherLearnerId);
    expect(await todo()).toMatchObject([
      { nextAction: "RESUME", nextUnitId: fixture.quizUnitId },
    ]);
    // The course page goes to the same lesson.
    const course = await api()
      .get(`/api/v1/enrollments/course/${fixture.courseSlug}`)
      .set("Cookie", ada)
      .expect(200);
    expect(course.body).toMatchObject({
      enrollment: { id: enrollment.id },
      nextUnitId: fixture.quizUnitId,
    });

    await attempt(learnerId);
    expect((await todo())[0]?.nextUnitId).toBeNull();
    await fixture.owner.quizAttempt.deleteMany({ where: { quizId: fixture.quizId } });
  });

  it("asks to renew only a certificate of theirs that is about to run out", async () => {
    const finished = (slug: string) => enrolled(slug, { status: "COMPLETED" });

    await finished("no-certificate");
    await certificate((await finished("never-expires")).courseId, { expiresAt: null });
    // The fixture organisation's window is 30 days.
    await certificate((await finished("months-left")).courseId, {
      expiresAt: inDays(31),
    });
    await certificate((await finished("expired")).courseId, { expiresAt: inDays(-1) });
    await certificate((await finished("revoked")).courseId, {
      expiresAt: inDays(12),
      revokedAt: inDays(-2),
    });
    await certificate((await finished("somebody-elses")).courseId, {
      expiresAt: inDays(12),
      userId: otherLearnerId,
    });
    expect(await todo()).toEqual([]);

    await certificate((await finished("theirs")).courseId, { expiresAt: inDays(29) });
    expect((await todo()).map((row) => row.course.title)).toEqual(["theirs"]);
  });

  it("does not ask again once it has been renewed, unless that one was revoked", async () => {
    const { courseId } = await enrolled("renewed", { status: "COMPLETED" });
    // The new one first, so it is not only the order they were made in.
    const renewal = await certificate(courseId, {
      issuedAt: inDays(-1),
      expiresAt: inDays(364),
    });
    await certificate(courseId, { expiresAt: inDays(12) });
    expect(await todo()).toEqual([]);

    await fixture.owner.certificate.update({
      where: { id: renewal.id },
      data: { revokedAt: new Date() },
    });
    expect((await todo()).map((row) => row.nextAction)).toEqual(["RENEW"]);
  });

  it("leaves out drafts and other people's courses", async () => {
    await enrolled("draft", { draft: true, dueAt: inDays(1) });
    await enrolled("bo", { userId: otherLearnerId, dueAt: inDays(1) });
    await enrolled("ada", { dueAt: inDays(1) });

    expect((await todo()).map((row) => row.course.title)).toEqual(["ada"]);
  });

  it("does not put a course to renew among the ones in progress", async () => {
    const renew = await enrolled("renew", { status: "COMPLETED", dueAt: inDays(-300) });
    await certificate(renew.courseId, { expiresAt: inDays(12) });

    const response = await api().get("/api/v1/me/home").set("Cookie", ada).expect(200);
    const home = LearnerHomeSchema.parse(response.body);
    expect(home.todo).toHaveLength(1);
    expect(home.continueLearning).toBeNull();
    expect(home.dueSoon).toEqual([]);
    expect(home.inProgress).toEqual([]);
  });
});

describe("my learning", () => {
  beforeEach(async () => {
    await api()
      .post(`/api/v1/enrollments/self/${fixture.courseId}`)
      .set("Cookie", ada)
      .expect(200);
  });

  it("lists what you are on, with the course joined to it", async () => {
    const response = await api()
      .get("/api/v1/me/learning")
      .set("Cookie", ada)
      .expect(200);

    expect(response.body.total).toBe(1);
    expect(response.body.items[0].course.title).toBe("Fixture Course");
    expect(response.body.items[0].nextUnitTitle).toBe("Read this");
  });

  it("filters by status", async () => {
    const started = await api()
      .get("/api/v1/me/learning?status=IN_PROGRESS")
      .set("Cookie", ada)
      .expect(200);

    expect(started.body.total).toBe(0);

    const untouched = await api()
      .get("/api/v1/me/learning?status=NOT_STARTED")
      .set("Cookie", ada)
      .expect(200);

    expect(untouched.body.total).toBe(1);
  });

  it("rejects a status that is not one", async () => {
    await api().get("/api/v1/me/learning?status=BANANA").set("Cookie", ada).expect(422);
  });
});

describe("preferences", () => {
  it("saves the ones that belong to the person rather than the browser", async () => {
    const response = await api()
      .patch("/api/v1/me/preferences")
      .set("Cookie", ada)
      .send({
        reduceMotion: true,
        theme: "dark",
        leaderboardOptIn: false,
        notifications: {
          courseAssigned: false,
          dueSoon: true,
          overdue: true,
          submissionGraded: false,
          certificateEarned: true,
          weeklySummary: false,
        },
      })
      .expect(200);

    const user = UserSchema.parse(response.body);

    expect(user.preferences.theme).toBe("dark");
    expect(user.preferences.reduceMotion).toBe(true);
    expect(user.preferences.leaderboardOptIn).toBe(false);
    expect(user.preferences.notifications.courseAssigned).toBe(false);
  });

  it("is reflected in the session on the next request", async () => {
    // The theme follows the person to another machine, which is the whole
    // reason it is on their record rather than in localStorage.
    const session = await api().get("/api/v1/auth/me").set("Cookie", ada).expect(200);
    expect(session.body.user.preferences.theme).toBe("dark");
  });

  it("refuses a theme that is not one of the three", async () => {
    const response = await api()
      .patch("/api/v1/me/preferences")
      .set("Cookie", ada)
      .send({
        reduceMotion: false,
        theme: "neon",
        leaderboardOptIn: true,
        notifications: {
          courseAssigned: true,
          dueSoon: true,
          overdue: true,
          submissionGraded: true,
          certificateEarned: true,
          weeklySummary: true,
        },
      })
      .expect(422);

    expect(response.body.fieldErrors.theme).toBeDefined();
  });
});
