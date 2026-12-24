import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { CourseCompletionSchema, CourseOutlineSchema } from "@corelearn/contracts";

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
 * Finishing a course, whichever lesson finishes it — and what an author's
 * edits to a live course do to the people on it.
 *
 * Found on production (QA run 2026-11-25): a course whose last lesson was an
 * assignment showed "Finished" and issued no certificate (DECISIONS 232); one
 * click on Add → Video on a published course put an empty lesson in front of
 * learners and moved a finished learner back to 50% (DECISIONS 233); an
 * assignment's brief could not be written (DECISIONS 235); a group's courses
 * never reached its members (DECISIONS 234).
 */

let app: INestApplication;
let fixture: LearningFixture;
let ada: string;
let bo: string;
let eve: string;
let adaId: string;
let boId: string;
let sectionId: string;
let enrollmentId: string;

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  const at = <T extends request.Test>(test: T) =>
    test.set("X-Forwarded-For", ip).set("Host", fixture.host);
  return {
    get: (url: string) => at(agent.get(url)),
    post: (url: string) => at(agent.post(url)),
    patch: (url: string) => at(agent.patch(url)),
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

/** Reads, plays and passes everything in the fixture course, ending on the quiz. */
async function finishTheCourse(cookie: string, enrolment: string): Promise<void> {
  // Opened long enough ago to have been read and watched. DECISIONS 268.
  await fixture.openedAgo(enrolment, fixture.textUnitId);
  await fixture.openedAgo(enrolment, fixture.videoUnitId);

  await api()
    .post("/api/v1/progress/complete")
    .set("Cookie", cookie)
    .send({ enrollmentId: enrolment, unitId: fixture.textUnitId, completed: true })
    .expect(200);

  await api()
    .post("/api/v1/progress/complete")
    .set("Cookie", cookie)
    .send({
      enrollmentId: enrolment,
      unitId: fixture.videoUnitId,
      blockId: VIDEO_BLOCK_ID,
      completed: true,
      positionSeconds: 100,
      watchedSeconds: 100,
    })
    .expect(200);

  const attempt = await api()
    .post(`/api/v1/quizzes/${fixture.quizId}/attempts`)
    .set("Cookie", cookie)
    .expect(201);

  await api()
    .post(`/api/v1/quizzes/attempts/${attempt.body.id as string}/submit`)
    .set("Cookie", cookie)
    .send({
      answers: [
        {
          type: "SINGLE",
          questionId: fixture.questionId,
          optionId: fixture.rightOptionId,
        },
      ],
    })
    .expect(200);
}

async function enrolment(userId: string) {
  return fixture.owner.enrollment.findUniqueOrThrow({
    where: { userId_courseId: { userId, courseId: fixture.courseId } },
    select: { id: true, status: true, progressPercent: true, unitsRemaining: true },
  });
}

/** A lesson added through the builder, as an author would. Returns its id. */
async function addLesson(type: "TEXT" | "ASSIGNMENT", title: string): Promise<string> {
  const response = await api()
    .post("/api/v1/units")
    .set("Cookie", eve)
    .send({ sectionId, title, type })
    .expect(201);

  const units = (response.body.sections as { units: { id: string; title: string }[] }[])
    .flatMap((section) => section.units)
    .filter((unit) => unit.title === title);
  return units.at(-1)!.id;
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  ada = await signIn(fixture.learnerEmail);
  bo = await signIn(fixture.otherLearnerEmail);
  eve = await signIn(fixture.adminEmail);

  const [adaRow, boRow, section] = await Promise.all([
    fixture.owner.user.findFirstOrThrow({ where: { email: fixture.learnerEmail } }),
    fixture.owner.user.findFirstOrThrow({ where: { email: fixture.otherLearnerEmail } }),
    fixture.owner.section.findFirstOrThrow({ where: { courseId: fixture.courseId } }),
  ]);
  adaId = adaRow.id;
  boId = boRow.id;
  sectionId = section.id;

  // The fixture course awards nothing; this one awards a certificate.
  const template = await fixture.owner.certificateTemplate.create({
    data: {
      tenantId: fixture.tenantId,
      name: "Fixture certificate",
      fields: [],
      expiresAfterDays: null,
    },
  });
  await fixture.owner.course.update({
    where: { id: fixture.courseId },
    data: { certificateTemplateId: template.id },
  });
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(async () => {
  await fixture.owner.enrollment.deleteMany({ where: { courseId: fixture.courseId } });
  await fixture.owner.quizAttempt.deleteMany({ where: { quizId: fixture.quizId } });
  await fixture.owner.pointsEvent.deleteMany({ where: { tenantId: fixture.tenantId } });
  await fixture.owner.certificate.deleteMany({ where: { tenantId: fixture.tenantId } });
  await fixture.owner.groupMember.deleteMany({ where: { tenantId: fixture.tenantId } });
  await fixture.owner.group.deleteMany({ where: { tenantId: fixture.tenantId } });
  // Only the fixture's three lessons, whatever a test before added.
  await fixture.owner.unit.deleteMany({
    where: {
      sectionId,
      id: { notIn: [fixture.textUnitId, fixture.videoUnitId, fixture.quizUnitId] },
    },
  });

  const response = await api()
    .post(`/api/v1/enrollments/self/${fixture.courseId}`)
    .set("Cookie", ada)
    .expect(200);
  enrollmentId = response.body.enrollment.id as string;
});

describe("a course finished by passing its last lesson, a quiz", () => {
  it("issues the certificate and the course's points, once", async () => {
    await finishTheCourse(ada, enrollmentId);

    expect((await enrolment(adaId)).status).toBe("COMPLETED");

    const certificates = await fixture.owner.certificate.findMany({
      where: { userId: adaId, courseId: fixture.courseId },
    });
    expect(certificates).toHaveLength(1);

    const coursePoints = await fixture.owner.pointsEvent.count({
      where: { userId: adaId, reason: "COURSE_COMPLETED" },
    });
    expect(coursePoints).toBe(1);
  });

  it("still opens the celebration when the player reports the quiz lesson", async () => {
    await finishTheCourse(ada, enrollmentId);

    // What the player does after a pass.
    const response = await api()
      .post("/api/v1/progress/complete")
      .set("Cookie", ada)
      .send({ enrollmentId, unitId: fixture.quizUnitId, completed: true })
      .expect(200);

    const completion = CourseCompletionSchema.parse(response.body.completion);
    const certificate = await fixture.owner.certificate.findFirstOrThrow({
      where: { userId: adaId, courseId: fixture.courseId },
    });
    expect(completion.certificateId).toBe(certificate.id);
    expect(completion.pointsEarned).toBe(150);

    // Reporting it did not award anything a second time.
    expect(
      await fixture.owner.pointsEvent.count({
        where: { userId: adaId, reason: "COURSE_COMPLETED" },
      }),
    ).toBe(1);
  });
});

describe("an author editing a live course", () => {
  it("leaves somebody who finished it finished", async () => {
    await finishTheCourse(ada, enrollmentId);

    await addLesson("TEXT", "Added afterwards");

    const after = await enrolment(adaId);
    expect(after.status).toBe("COMPLETED");
    expect(after.progressPercent).toBe(100);
  });

  it("hides a lesson that is still being written from learners", async () => {
    const draft = await addLesson("TEXT", "Still being written");

    const outline = await api()
      .get(`/api/v1/courses/id/${fixture.courseId}/outline`)
      .set("Cookie", ada)
      .expect(200);
    const ids = CourseOutlineSchema.parse(outline.body).sections.flatMap((section) =>
      section.units.map((unit) => unit.id),
    );
    expect(ids).not.toContain(draft);

    // Not one more lesson left, and not playable.
    expect((await enrolment(adaId)).unitsRemaining).toBe(3);
    await api()
      .get(`/api/v1/progress/course/${fixture.courseSlug}/unit/${draft}`)
      .set("Cookie", ada)
      .expect(404);
  });

  it("shows it once it has been written", async () => {
    const draft = await addLesson("TEXT", "Written in a minute");

    const course = await fixture.owner.unit.findUniqueOrThrow({ where: { id: draft } });
    const content = course.content as { blocks: { id: string }[] };
    await api()
      .patch(`/api/v1/units/${draft}`)
      .set("Cookie", eve)
      .send({
        content: {
          type: "PAGE",
          blocks: [
            {
              id: content.blocks[0]!.id,
              kind: "TEXT",
              style: "PLAIN",
              html: "<p>Done.</p>",
            },
          ],
        },
      })
      .expect(200);

    expect((await enrolment(adaId)).unitsRemaining).toBe(4);
  });
});

describe("an assignment's brief", () => {
  it("can be written, and until it is the lesson blocks publishing and is hidden", async () => {
    const lesson = await addLesson("ASSIGNMENT", "Hand something in");

    const before = await api()
      .get(`/api/v1/courses/id/${fixture.courseId}/publish-check`)
      .set("Cookie", eve)
      .expect(200);
    expect(
      (before.body.issues as { unitId: string | null; blocking: boolean }[]).some(
        (issue) => issue.unitId === lesson && issue.blocking,
      ),
    ).toBe(true);

    await api()
      .patch(`/api/v1/units/${lesson}/assignment`)
      .set("Cookie", eve)
      .send({
        instructions: "Photograph one hazard at your desk and say how you fixed it.",
        allowText: true,
        allowFiles: true,
        acceptedFileTypes: [".pdf", ".png", ".jpg", ".jpeg"],
        maxFileSizeBytes: 5 * 1024 * 1024,
      })
      .expect(200);

    const assignment = await fixture.owner.assignment.findUniqueOrThrow({
      where: { unitId: lesson },
    });
    expect(assignment.instructions).toBe(
      "Photograph one hazard at your desk and say how you fixed it.",
    );
    expect(assignment.acceptedFileTypes).toEqual([".pdf", ".png", ".jpg", ".jpeg"]);

    const after = await api()
      .get(`/api/v1/courses/id/${fixture.courseId}/publish-check`)
      .set("Cookie", eve)
      .expect(200);
    expect(
      (after.body.issues as { unitId: string | null }[]).some(
        (issue) => issue.unitId === lesson,
      ),
    ).toBe(false);

    expect((await enrolment(adaId)).unitsRemaining).toBe(4);
  });

  it("refuses a brief that takes nothing", async () => {
    const lesson = await addLesson("ASSIGNMENT", "Hand nothing in");

    await api()
      .patch(`/api/v1/units/${lesson}/assignment`)
      .set("Cookie", eve)
      .send({
        instructions: "Something",
        allowText: false,
        allowFiles: false,
        acceptedFileTypes: [],
        maxFileSizeBytes: 1024,
      })
      .expect(422);
  });

  it("cannot be written by a learner", async () => {
    const lesson = await addLesson("ASSIGNMENT", "Not yours to write");

    await api()
      .patch(`/api/v1/units/${lesson}/assignment`)
      .set("Cookie", ada)
      .send({
        instructions: "Mine now",
        allowText: true,
        allowFiles: false,
        acceptedFileTypes: [],
        maxFileSizeBytes: 1024,
      })
      .expect(403);
  });

  it("takes the lesson's title when the lesson is renamed", async () => {
    const lesson = await addLesson("ASSIGNMENT", "New assignment");

    await api()
      .patch(`/api/v1/units/${lesson}`)
      .set("Cookie", eve)
      .send({ title: "Hazard spotting task" })
      .expect(200);

    const assignment = await fixture.owner.assignment.findUniqueOrThrow({
      where: { unitId: lesson },
    });
    expect(assignment.title).toBe("Hazard spotting task");
  });
});

describe("a group's courses", () => {
  async function saveGroup(input: { groupId: string | null; courseIds: string[] }) {
    const response = await api()
      .post("/api/v1/groups")
      .set("Cookie", eve)
      .send({
        groupId: input.groupId,
        name: "Fixture group",
        description: "",
        autoEnrollCourseIds: input.courseIds,
        autoEnrollPathIds: [],
      })
      .expect((res) => {
        expect([200, 201]).toContain(res.status);
      });
    return response.body.id as string;
  }

  async function setMembers(groupId: string, userIds: string[]) {
    await api()
      .post("/api/v1/groups/members")
      .set("Cookie", eve)
      .send({ groupId, userIds })
      .expect((res) => {
        expect([200, 201]).toContain(res.status);
      });
  }

  it("enrol somebody when they join the group", async () => {
    const groupId = await saveGroup({ groupId: null, courseIds: [fixture.courseId] });
    await setMembers(groupId, [boId]);

    const row = await fixture.owner.enrollment.findUnique({
      where: { userId_courseId: { userId: boId, courseId: fixture.courseId } },
      select: { source: true, status: true },
    });
    expect(row).toEqual({ source: "GROUP", status: "NOT_STARTED" });
  });

  it("enrol the people already in it when the group gains a course", async () => {
    const groupId = await saveGroup({ groupId: null, courseIds: [] });
    await setMembers(groupId, [boId]);
    expect(
      await fixture.owner.enrollment.count({
        where: { userId: boId, courseId: fixture.courseId },
      }),
    ).toBe(0);

    await saveGroup({ groupId, courseIds: [fixture.courseId] });

    expect(
      await fixture.owner.enrollment.count({
        where: { userId: boId, courseId: fixture.courseId, source: "GROUP" },
      }),
    ).toBe(1);
  });

  it("leave an existing enrolment alone, and never un-enrol", async () => {
    // Ada enrolled herself in beforeEach.
    const groupId = await saveGroup({ groupId: null, courseIds: [fixture.courseId] });
    await setMembers(groupId, [adaId]);

    const ada = await fixture.owner.enrollment.findUniqueOrThrow({
      where: { userId_courseId: { userId: adaId, courseId: fixture.courseId } },
      select: { source: true },
    });
    expect(ada.source).toBe("SELF");

    await saveGroup({ groupId, courseIds: [] });
    await setMembers(groupId, []);
    expect(
      await fixture.owner.enrollment.count({
        where: { userId: adaId, courseId: fixture.courseId },
      }),
    ).toBe(1);
  });
});

describe("the level ladder", () => {
  it("is there, so the gamification summary answers", async () => {
    await api().get("/api/v1/gamification/summary").set("Cookie", bo).expect(200);
  });
});
