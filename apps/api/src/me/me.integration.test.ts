import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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
