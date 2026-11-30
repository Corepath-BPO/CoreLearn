import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { EnrollmentSchema, PlayerUnitSchema } from "@corelearn/contracts";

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
 * Recording progress, against a course built to exercise the rules.
 *
 * The load-bearing group is "a unit's own rule is enforced". Without it,
 * `{ completed: true }` is taken on faith and a learner who sends it for every
 * unit finishes the course, collects the points and is issued a certificate
 * having done none of the work. That is not a hypothetical — it is what this
 * code did until the test below was written.
 */

let app: INestApplication;
let fixture: LearningFixture;
let ada: string;
let bo: string;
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

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  ada = await signIn(fixture.learnerEmail);
  bo = await signIn(fixture.otherLearnerEmail);
});

afterAll(async () => {
  await fixture.cleanUp();
  await app.close();
});

/** A clean enrolment before each test, so none of them depend on the last. */
beforeEach(async () => {
  await fixture.owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });
  await fixture.owner.quizAttempt.deleteMany({ where: { quizId: fixture.quizId } });
  await fixture.owner.pointsEvent.deleteMany({ where: { tenantId: fixture.tenantId } });

  const response = await api()
    .post(`/api/v1/enrollments/self/${fixture.courseId}`)
    .set("Cookie", ada)
    .expect(200);

  enrollmentId = response.body.enrollment.id;
});

describe("enrolling yourself", () => {
  it("starts at nothing, with the outline's totals filled in", async () => {
    const response = await api()
      .get(`/api/v1/enrollments/course/${fixture.courseSlug}`)
      .set("Cookie", ada)
      .expect(200);

    const enrollment = EnrollmentSchema.parse(response.body.enrollment);

    expect(enrollment.status).toBe("NOT_STARTED");
    expect(enrollment.progressPercent).toBe(0);
    expect(enrollment.unitsRemaining).toBe(3);
    // Three units of five minutes each, summed from the outline rather than
    // from the course's own stored estimate.
    expect(enrollment.minutesRemaining).toBe(15);
    expect(response.body.nextUnitTitle).toBe("Read this");
  });

  it("is idempotent, so pressing Enrol twice enrols once", async () => {
    await api()
      .post(`/api/v1/enrollments/self/${fixture.courseId}`)
      .set("Cookie", ada)
      .expect(200);

    const count = await fixture.owner.enrollment.count({
      where: { courseId: fixture.courseId },
    });

    expect(count).toBe(1);
  });
});

describe("a unit's own completion rule", () => {
  it("lets a reading page be finished once it has been open long enough", async () => {
    // Reaching the end is the player's word; the time it was open is not.
    await fixture.openedAgo(enrollmentId, fixture.textUnitId);
    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({ enrollmentId, unitId: fixture.textUnitId, completed: true })
      .expect(200);
  });

  it("refuses a page finished the moment it was opened", async () => {
    // The whole of "Mark complete without reading": the first write for the
    // lesson is its opening, and its minimum time starts there. DECISIONS 267.
    const response = await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({ enrollmentId, unitId: fixture.textUnitId, completed: true })
      .expect(422);

    expect(response.body.code).toBe("NOT_ALLOWED");
    expect(response.body.message).toContain("a little longer");
  });

  it("counts the minimum time from when the page was first opened", async () => {
    // Five-minute lesson: half of it, two minutes at most, so 120 seconds.
    await fixture.openedAgo(enrollmentId, fixture.textUnitId, 60);
    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({ enrollmentId, unitId: fixture.textUnitId, completed: true })
      .expect(422);

    await fixture.openedAgo(enrollmentId, fixture.textUnitId, 121);
    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({ enrollmentId, unitId: fixture.textUnitId, completed: true })
      .expect(200);
  });

  it("refuses a video unit that was not watched", async () => {
    await fixture.openedAgo(enrollmentId, fixture.videoUnitId);
    const response = await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        completed: true,
        positionSeconds: 0,
        watchedSeconds: 0,
      })
      .expect(422);

    expect(response.body.code).toBe("NOT_ALLOWED");
  });

  it("refuses a video whose playhead was dragged to the end", async () => {
    // Where the playhead is says nothing about what was watched: dragging it
    // to the end used to finish the lesson. DECISIONS 267.
    await fixture.openedAgo(enrollmentId, fixture.videoUnitId);
    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        completed: true,
        positionSeconds: 100,
      })
      .expect(422);
  });

  it("refuses a video watched to less than the required share", async () => {
    // 85 of 100 seconds against a rule of 90%, less two seconds' grace.
    await fixture.openedAgo(enrollmentId, fixture.videoUnitId);
    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        completed: true,
        positionSeconds: 85,
        watchedSeconds: 85,
      })
      .expect(422);
  });

  it("accepts a video watched far enough", async () => {
    await fixture.openedAgo(enrollmentId, fixture.videoUnitId);
    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        completed: true,
        positionSeconds: 90,
        watchedSeconds: 90,
      })
      .expect(200);
  });

  it("remembers how far somebody got, so rewinding does not undo it", async () => {
    // Watched far enough in one report, then back near the start in the
    // next — which is what a player that has been scrubbed backwards sends.
    await fixture.openedAgo(enrollmentId, fixture.videoUnitId);
    await api()
      .post("/api/v1/progress")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        positionSeconds: 95,
        watchedSeconds: 95,
      })
      .expect(200);

    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        completed: true,
        positionSeconds: 10,
        watchedSeconds: 10,
      })
      .expect(200);
  });

  it("takes a position with no block as the page's one video's", async () => {
    // What a player opened before lessons became pages sends.
    await fixture.openedAgo(enrollmentId, fixture.videoUnitId);
    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        completed: true,
        positionSeconds: 90,
        watchedSeconds: 90,
      })
      .expect(200);

    const row = await fixture.owner.unitProgress.findFirstOrThrow({
      where: { enrollmentId, unitId: fixture.videoUnitId },
      select: { blockPositions: true, blockWatched: true },
    });
    expect(row.blockPositions).toEqual({ [VIDEO_BLOCK_ID]: 90 });
    expect(row.blockWatched).toEqual({ [VIDEO_BLOCK_ID]: 90 });
  });

  it("credits no more watched time than has really passed", async () => {
    /*
     * The video is 100 seconds; one request a moment after opening says all
     * of it was watched. The server credits what the clock allows — a few
     * seconds of slack — and the lesson stays unfinished.
     */
    await api()
      .post("/api/v1/progress")
      .set("Cookie", ada)
      .send({ enrollmentId, unitId: fixture.videoUnitId })
      .expect(200);

    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        completed: true,
        positionSeconds: 100,
        watchedSeconds: 100,
      })
      .expect(422);

    const row = await fixture.owner.unitProgress.findFirstOrThrow({
      where: { enrollmentId, unitId: fixture.videoUnitId },
      select: { blockWatched: true, openedAt: true },
    });
    expect(row.openedAt).not.toBeNull();
  });

  it("credits watched time at up to twice the time that has passed", async () => {
    // Opened 30 seconds ago: 2x is 60 seconds of video, plus 5 of slack.
    await fixture.openedAgo(enrollmentId, fixture.videoUnitId, 30);
    await api()
      .post("/api/v1/progress")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        positionSeconds: 100,
        watchedSeconds: 100,
      })
      .expect(200);

    const row = await fixture.owner.unitProgress.findFirstOrThrow({
      where: { enrollmentId, unitId: fixture.videoUnitId },
      select: { blockWatched: true },
    });
    const credited = (row.blockWatched as Record<string, number>)[VIDEO_BLOCK_ID] ?? 0;
    expect(credited).toBeGreaterThanOrEqual(64);
    expect(credited).toBeLessThan(70);
  });

  it("does not save up time spent re-watching to spend on the end", async () => {
    // An hour open, but the clock moves on with every report: a report that
    // earns nothing still resets it, so the next one is worth only the
    // seconds since.
    await fixture.openedAgo(enrollmentId, fixture.videoUnitId);
    await api()
      .post("/api/v1/progress")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        positionSeconds: 10,
        watchedSeconds: 10,
      })
      .expect(200);

    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        completed: true,
        positionSeconds: 100,
        watchedSeconds: 100,
      })
      .expect(422);
  });

  it("refuses a quiz unit with no passing attempt", async () => {
    const response = await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({ enrollmentId, unitId: fixture.quizUnitId, completed: true })
      .expect(422);

    expect(response.body.message).toContain("Pass the quiz");
  });

  it("cannot be talked round by marking every unit at once", async () => {
    /*
     * The whole attack in one test: send `completed: true` for everything and
     * see whether the course finishes. Two of the three units have rules, so
     * two of the three requests fail and the course does not complete.
     */
    for (const unitId of [fixture.textUnitId, fixture.videoUnitId, fixture.quizUnitId]) {
      await api()
        .post("/api/v1/progress/complete")
        .set("Cookie", ada)
        .send({ enrollmentId, unitId, completed: true });
    }

    const enrollment = await fixture.owner.enrollment.findUniqueOrThrow({
      where: { id: enrollmentId },
      select: { status: true, progressPercent: true },
    });

    expect(enrollment.status).not.toBe("COMPLETED");
    expect(enrollment.progressPercent).toBeLessThan(100);
  });
});

describe("whose progress it is", () => {
  it("refuses somebody writing to another person's enrolment", async () => {
    // Row-level security keeps one organisation out of another's data. It says
    // nothing about one colleague and the next, which is what this checks.
    const response = await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", bo)
      .send({ enrollmentId, unitId: fixture.textUnitId, completed: true })
      .expect(403);

    expect(response.body.code).toBe("FORBIDDEN");
  });

  it("refuses a unit that belongs to a different course", async () => {
    const stranger = await fixture.owner.unit.findFirstOrThrow({
      where: { section: { course: { slug: { not: fixture.courseSlug } } } },
      select: { id: true },
    });

    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({ enrollmentId, unitId: stranger.id, completed: true })
      .expect(404);
  });
});

describe("the enrolment's stored totals", () => {
  it("agree with the outline after each step", async () => {
    await fixture.openedAgo(enrollmentId, fixture.textUnitId);
    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({ enrollmentId, unitId: fixture.textUnitId, completed: true })
      .expect(200);

    const after = await api()
      .get(`/api/v1/enrollments/course/${fixture.courseSlug}`)
      .set("Cookie", ada)
      .expect(200);

    const enrollment = EnrollmentSchema.parse(after.body.enrollment);

    expect(enrollment.status).toBe("IN_PROGRESS");
    expect(enrollment.unitsRemaining).toBe(2);
    expect(enrollment.minutesRemaining).toBe(10);
    expect(after.body.nextUnitTitle).toBe("Watch this");
  });

  it("never reads 100% while the course is unfinished", async () => {
    /*
     * Every unit can be complete while the course is not, because the rule
     * also wants the quiz passed. A full bar beside "In progress" tells the
     * learner nothing about what is left and teaches them not to trust the
     * number.
     *
     * The quiz unit is completed directly in the database here, because the
     * API correctly refuses to do it without a pass — which is the previous
     * group's subject.
     */
    await fixture.openedAgo(enrollmentId, fixture.textUnitId);
    await fixture.openedAgo(enrollmentId, fixture.videoUnitId);
    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({ enrollmentId, unitId: fixture.textUnitId, completed: true })
      .expect(200);

    await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({
        enrollmentId,
        unitId: fixture.videoUnitId,
        blockId: VIDEO_BLOCK_ID,
        completed: true,
        positionSeconds: 100,
        watchedSeconds: 100,
      })
      .expect(200);

    await fixture.owner.unitProgress.create({
      data: {
        enrollmentId,
        unitId: fixture.quizUnitId,
        tenantId: fixture.tenantId,
        status: "COMPLETED",
        positionSeconds: 0,
        completedAt: new Date(),
      },
    });

    // Any write triggers the rollup; this one changes nothing else.
    const response = await api()
      .post("/api/v1/progress")
      .set("Cookie", ada)
      .send({ enrollmentId, unitId: fixture.textUnitId })
      .expect(200);

    const enrollment = EnrollmentSchema.parse(response.body);

    expect(enrollment.unitsRemaining).toBe(0);
    expect(enrollment.status).not.toBe("COMPLETED");
    expect(enrollment.progressPercent).toBe(99);
  });
});

describe("the player", () => {
  it("returns the unit with its place in the course", async () => {
    const response = await api()
      .get(`/api/v1/progress/course/${fixture.courseSlug}/unit/${fixture.videoUnitId}`)
      .set("Cookie", ada)
      .expect(200);

    const player = PlayerUnitSchema.parse(response.body);

    expect(player.unit.title).toBe("Watch this");
    expect(player.index).toBe(1);
    expect(player.totalUnits).toBe(3);
    expect(player.previousUnitId).toBe(fixture.textUnitId);
    expect(player.nextUnitId).toBe(fixture.quizUnitId);
    expect(player.sectionTitle).toBe("The only section");
  });

  it("gives a unit nobody has opened something to resume from", async () => {
    // Rather than a null the player would have to handle.
    const response = await api()
      .get(`/api/v1/progress/course/${fixture.courseSlug}/unit/${fixture.textUnitId}`)
      .set("Cookie", ada)
      .expect(200);

    expect(response.body.progress.status).toBe("NOT_STARTED");
    expect(response.body.progress.positionSeconds).toBe(0);
  });

  it("is a 404 for somebody not enrolled, not a 403", async () => {
    // Bo has not enrolled. They have not been refused a lesson, they have
    // asked for a page that does not exist for them.
    await api()
      .get(`/api/v1/progress/course/${fixture.courseSlug}/unit/${fixture.textUnitId}`)
      .set("Cookie", bo)
      .expect(404);
  });
});

describe("previewing a lesson", () => {
  it("opens for somebody who builds courses, unenrolled, with nothing to record", async () => {
    const admin = await signIn(fixture.adminEmail);
    const response = await api()
      .get(`/api/v1/progress/course/${fixture.courseSlug}/unit/${fixture.videoUnitId}`)
      .set("Cookie", admin)
      .expect(200);

    const player = PlayerUnitSchema.parse(response.body);
    expect(player.unit.id).toBe(fixture.videoUnitId);
    expect(player.enrollment).toBeNull();
    expect(player.progress).toBeNull();
  });

  it("is still not there for a learner who is not enrolled", async () => {
    await api()
      .get(`/api/v1/progress/course/${fixture.courseSlug}/unit/${fixture.videoUnitId}`)
      .set("Cookie", bo)
      .expect(404);
  });
});
