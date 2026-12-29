import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { createOwnerClient, hashPassword, type PrismaClient } from "@corelearn/database";

import {
  DEMO_PASSWORD,
  PEOPLE,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";

/**
 * Every admin endpoint that takes an id, asked for another organisation's.
 *
 * tenancy.integration.test.ts proves the idea on courses. This is the rest of
 * what an organisation's admin can reach: people, certificates, groups, files,
 * reports, and the grading and marking queues. Eastwind's admin, signed in at
 * Eastwind's address, asks for Northwind's real ids and must get a 404 — the
 * same answer as for an id that never existed, so the response does not even
 * confirm the id is real somewhere. Lists must not contain any of them.
 *
 * Each read is asked from Northwind's own side too, and must succeed there:
 * without that control, a 404 could just mean the id or the route was wrong.
 * The writes have no such control (it would change the seed); instead the
 * rows they aimed at are read back afterwards, unchanged.
 */

const OTHER_SLUG = "eastwind-cross-org-fixture";
const OTHER_HOST = `${OTHER_SLUG}.corelearn.app`;
const OTHER_EMAIL = "rui@eastwind.example";

let app: INestApplication;
let owner: PrismaClient;
let otherTenantId: string;
let northwindCookie: string;
let eastwindCookie: string;

/** Northwind's real ids, from the seed (and one file and one written answer made here). */
const theirs = {
  learnerId: "",
  learnerEmail: PEOPLE.learner,
  certificateId: "",
  groupId: "",
  groupName: "",
  fileId: "",
  assignmentId: "",
  submissionId: "",
  quizId: "",
  /** An attempt with a written answer waiting to be marked, made here. */
  markingAttemptId: "",
  courseTitle: "",
  /** Every Northwind course, because the queues and reports name courses. */
  courseTitles: [] as string[],
};

/** In every Northwind person's address, which the reports print. */
const NORTHWIND_MAIL = "@northwind.example";

/** Northwind's written answer in the marking queue, made here. */
const MARKING_QUESTION_ID = "019b4f00-0000-7000-8000-c0ffee000002";
const MARKING_ATTEMPT_ID = "019b4f00-0000-7000-8000-c0ffee000003";
const MARKING_ANSWER = "Northwind-only written answer, waiting to be marked.";

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    get: (url: string) => agent.get(url).set("X-Forwarded-For", ip),
    post: (url: string) => agent.post(url).set("X-Forwarded-For", ip),
    delete: (url: string) => agent.delete(url).set("X-Forwarded-For", ip),
  };
};

const asEastwind = {
  get: (url: string) =>
    api().get(url).set("Host", OTHER_HOST).set("Cookie", eastwindCookie),
  post: (url: string) =>
    api().post(url).set("Host", OTHER_HOST).set("Cookie", eastwindCookie),
  delete: (url: string) =>
    api().delete(url).set("Host", OTHER_HOST).set("Cookie", eastwindCookie),
};
const asNorthwind = {
  get: (url: string) => api().get(url).set("Cookie", northwindCookie),
};

beforeAll(async () => {
  app = await createTestApp();

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  // Only to build the fixture and to read rows back; the app runs on the
  // unprivileged role.
  owner = createOwnerClient({ connectionString: url });

  const tenant = await owner.tenant.upsert({
    where: { slug: OTHER_SLUG },
    update: {},
    create: {
      name: "Eastwind Logistics",
      slug: OTHER_SLUG,
      productName: null,
      logoUrl: null,
      markUrl: null,
      brandColor: "#1f7a5c",
      weeklyGoalMinutes: 60,
      gamificationEnabled: false,
      leaderboardsEnabled: false,
      selfEnrolmentEnabled: true,
      certificateExpiryRemindersDays: 14,
    },
    select: { id: true },
  });
  otherTenantId = tenant.id;

  await owner.user.upsert({
    where: { tenantId_email: { tenantId: otherTenantId, email: OTHER_EMAIL } },
    update: {},
    create: {
      tenantId: otherTenantId,
      email: OTHER_EMAIL,
      firstName: "Rui",
      lastName: "Tanaka",
      avatarUrl: null,
      passwordHash: await hashPassword(DEMO_PASSWORD),
      // Every permission an organisation has, so a 404 is the tenancy
      // boundary and not a missing permission.
      role: "ADMIN",
      status: "ACTIVE",
      department: null,
      location: null,
      hireDate: null,
      reduceMotion: false,
      theme: "system",
      leaderboardOptIn: true,
      notifyCourseAssigned: true,
      notifyDueSoon: true,
      notifyOverdue: true,
      notifySubmissionGraded: true,
      notifyCertificateEarned: true,
      notifyWeeklySummary: false,
      lastActiveAt: null,
    },
  });

  const northwind = await owner.tenant.findFirstOrThrow({
    where: { slug: "northwind" },
    select: { id: true },
  });
  const inNorthwind = { tenantId: northwind.id };

  const learner = await owner.user.findFirstOrThrow({
    where: { ...inNorthwind, email: PEOPLE.learner },
    select: { id: true },
  });
  theirs.learnerId = learner.id;

  const admin = await owner.user.findFirstOrThrow({
    where: { ...inNorthwind, email: PEOPLE.admin },
    select: { id: true },
  });

  const certificate = await owner.certificate.findFirstOrThrow({
    where: { ...inNorthwind, revokedAt: null },
    select: { id: true },
  });
  theirs.certificateId = certificate.id;

  const group = await owner.group.findFirstOrThrow({
    where: inNorthwind,
    select: { id: true, name: true },
  });
  theirs.groupId = group.id;
  theirs.groupName = group.name;

  // An ungraded one, so the grading queue has something of Northwind's in it.
  const submission = await owner.submission.findFirstOrThrow({
    where: { ...inNorthwind, status: "SUBMITTED" },
    select: { id: true, assignmentId: true },
  });
  theirs.submissionId = submission.id;
  theirs.assignmentId = submission.assignmentId;

  const quiz = await owner.quiz.findFirstOrThrow({
    where: inNorthwind,
    select: { id: true },
  });
  theirs.quizId = quiz.id;

  const course = await owner.course.findFirstOrThrow({
    where: { ...inNorthwind, status: "PUBLISHED" },
    select: { title: true },
  });
  theirs.courseTitle = course.title;
  theirs.courseTitles = (
    await owner.course.findMany({ where: inNorthwind, select: { title: true } })
  ).map((each) => each.title);

  // The seed uploads no files. A row is enough: details are read from it,
  // and the bytes are never asked for.
  const fileId = "019b4f00-0000-7000-8000-c0ffee000001";
  await owner.storedFile.upsert({
    where: { id: fileId },
    update: {},
    create: {
      id: fileId,
      tenantId: northwind.id,
      purpose: "SUBMISSION",
      key: `${northwind.id}/SUBMISSION/${fileId}`,
      fileName: "northwind-only.pdf",
      contentType: "application/pdf",
      sizeBytes: 1024,
      uploadedById: admin.id,
    },
  });
  theirs.fileId = fileId;

  // A written answer waiting to be marked, so the marking queue has something
  // of Northwind's in it. Made here rather than taken from the seed:
  // quizzes.integration.test.ts deletes every written question, the seed's
  // too, and the files share one database, so by now the seed's may be gone.
  // Submitted long ago, as the queue is oldest first and read a page at a time.
  await owner.quizAttempt.deleteMany({ where: { id: MARKING_ATTEMPT_ID } });
  await owner.question.deleteMany({ where: { id: MARKING_QUESTION_ID } });
  const lastQuestion = await owner.question.findFirst({
    where: { quizId: quiz.id },
    orderBy: { order: "desc" },
    select: { order: true },
  });
  await owner.question.create({
    data: {
      id: MARKING_QUESTION_ID,
      quizId: quiz.id,
      tenantId: northwind.id,
      order: (lastQuestion?.order ?? -1) + 1,
      type: "FREE_TEXT",
      prompt: "Say why, in your own words.",
      explanation: null,
      points: 10,
      body: { sampleAnswer: "Because of the reason." },
    },
  });
  const lastAttempt = await owner.quizAttempt.findFirst({
    where: { quizId: quiz.id, userId: learner.id },
    orderBy: { attemptNumber: "desc" },
    select: { attemptNumber: true },
  });
  await owner.quizAttempt.create({
    data: {
      id: MARKING_ATTEMPT_ID,
      quizId: quiz.id,
      userId: learner.id,
      tenantId: northwind.id,
      attemptNumber: (lastAttempt?.attemptNumber ?? 0) + 1,
      answers: [
        { type: "FREE_TEXT", questionId: MARKING_QUESTION_ID, text: MARKING_ANSWER },
      ],
      results: [
        {
          questionId: MARKING_QUESTION_ID,
          correct: false,
          pointsAwarded: 0,
          explanation: null,
          needsMarking: true,
          markerComment: null,
        },
      ],
      score: 0,
      passed: false,
      awaitingMarking: true,
      startedAt: new Date("2020-01-01T09:00:00Z"),
      submittedAt: new Date("2020-01-01T09:10:00Z"),
    },
  });
  theirs.markingAttemptId = MARKING_ATTEMPT_ID;

  const signIn = await api()
    .post("/api/v1/auth/login")
    .send({ email: PEOPLE.admin, password: DEMO_PASSWORD })
    .expect(200);
  northwindCookie = sessionCookie(signIn.headers["set-cookie"]);

  const otherSignIn = await api()
    .post("/api/v1/auth/login")
    .set("Host", OTHER_HOST)
    .send({ email: OTHER_EMAIL, password: DEMO_PASSWORD })
    .expect(200);
  eastwindCookie = sessionCookie(otherSignIn.headers["set-cookie"]);
});

afterAll(async () => {
  await owner.storedFile.deleteMany({ where: { id: theirs.fileId } });
  await owner.quizAttempt.deleteMany({ where: { id: MARKING_ATTEMPT_ID } });
  await owner.question.deleteMany({ where: { id: MARKING_QUESTION_ID } });
  // Cascades to Eastwind's admin and their session.
  await owner.tenant.deleteMany({ where: { slug: OTHER_SLUG } });
  await owner.$disconnect();
  await app.close();
});

/** Reads by id: a 404 from Eastwind, and the record itself from Northwind. */
const reads: [string, () => string][] = [
  ["a person", () => `/api/v1/users/${theirs.learnerId}`],
  ["a certificate", () => `/api/v1/certificates/${theirs.certificateId}`],
  ["a group", () => `/api/v1/groups/${theirs.groupId}`],
  ["a file's details", () => `/api/v1/files/${theirs.fileId}/details`],
  ["an assignment", () => `/api/v1/assignments/${theirs.assignmentId}`],
  ["a quiz, as its author", () => `/api/v1/quizzes/${theirs.quizId}/author`],
];

describe("another organisation's record, asked for by its id", () => {
  it.each(reads)("%s is a 404", async (_name, path) => {
    const response = await asEastwind.get(path()).expect(404);
    expect(response.body.code).toBe("NOT_FOUND");
  });

  it.each(reads)("%s is there for its own organisation", async (_name, path) => {
    await asNorthwind.get(path()).expect(200);
  });

  it("is a 404 for a file asked for without a session, at the wrong address", async () => {
    // Downloads are public (a logo is drawn before sign-in), so this is the
    // one route where only the address stands between the two.
    await api().get(`/api/v1/files/${theirs.fileId}`).set("Host", OTHER_HOST).expect(404);
  });
});

/** Writes by id: a 404, and the row they aimed at untouched. */
describe("another organisation's record, changed by its id", () => {
  it("cannot be deactivated, reactivated or re-invited", async () => {
    await asEastwind.post(`/api/v1/users/${theirs.learnerId}/deactivate`).expect(404);
    await asEastwind.post(`/api/v1/users/${theirs.learnerId}/reactivate`).expect(404);
    await asEastwind
      .post(`/api/v1/users/${theirs.learnerId}/resend-invitation`)
      .expect(404);

    const learner = await owner.user.findUniqueOrThrow({
      where: { id: theirs.learnerId },
      select: { status: true },
    });
    expect(learner.status).toBe("ACTIVE");
  });

  it("cannot have a certificate revoked", async () => {
    await asEastwind.delete(`/api/v1/certificates/${theirs.certificateId}`).expect(404);

    const certificate = await owner.certificate.findUniqueOrThrow({
      where: { id: theirs.certificateId },
      select: { revokedAt: true },
    });
    expect(certificate.revokedAt).toBeNull();
  });

  it("cannot have a group deleted", async () => {
    await asEastwind.delete(`/api/v1/groups/${theirs.groupId}`).expect(404);

    expect(await owner.group.count({ where: { id: theirs.groupId } })).toBe(1);
  });

  it("cannot have a submission graded", async () => {
    await asEastwind
      .post("/api/v1/assignments/grade")
      .send({
        submissionId: theirs.submissionId,
        grade: 100,
        feedback: "Graded from the wrong organisation.",
        requestRevision: false,
      })
      .expect(404);

    const submission = await owner.submission.findUniqueOrThrow({
      where: { id: theirs.submissionId },
      select: { status: true, grade: true },
    });
    expect(submission.status).toBe("SUBMITTED");
    expect(submission.grade).toBeNull();
  });
});

/**
 * Lists and reports: none of Northwind's ids, names or addresses anywhere in
 * Eastwind's answer. Checked on the raw body, so a new field that leaks is
 * caught without this test knowing the field's name.
 */
const lists: [string, string][] = [
  ["the people list", "/api/v1/users?limit=100"],
  ["the certificates list", "/api/v1/certificates?limit=100"],
  ["the groups list", "/api/v1/groups"],
  ["the grading queue", "/api/v1/assignments/grading-queue?limit=100"],
  ["the quiz marking queue", "/api/v1/quizzes/marking-queue?limit=100"],
  ["the dashboard report", "/api/v1/reports/dashboard"],
  ["the course completion report", "/api/v1/reports/course-completion"],
  ["the learner progress report", "/api/v1/reports/learner-progress"],
];

const northwindTraces = () => [
  theirs.learnerId,
  theirs.learnerEmail,
  theirs.certificateId,
  theirs.groupId,
  theirs.submissionId,
  theirs.assignmentId,
  theirs.markingAttemptId,
  MARKING_ANSWER,
  NORTHWIND_MAIL,
  ...theirs.courseTitles,
];

describe("another organisation's records in a list", () => {
  it.each(lists)("%s has none of them", async (_name, path) => {
    const response = await asEastwind.get(path).expect(200);
    const body = JSON.stringify(response.body);

    for (const trace of northwindTraces()) {
      expect(body, `${path} contains ${trace}`).not.toContain(trace);
    }
  });

  it("counts nothing of theirs on the dashboard", async () => {
    // The dashboard is counts, not names, so a leak there shows as a number.
    // Eastwind has one admin and nothing else: nothing overdue, nothing to
    // mark, no drafts, no certificates, nobody invited.
    const ours = (await asEastwind.get("/api/v1/reports/dashboard").expect(200)).body as {
      actions: { kind: string; count: number }[];
    };
    const theirsToo = (await asNorthwind.get("/api/v1/reports/dashboard").expect(200))
      .body as {
      actions: { kind: string; count: number }[];
    };

    expect(ours.actions.filter((action) => action.count > 0)).toEqual([]);
    expect(theirsToo.actions.some((action) => action.count > 0)).toBe(true);
  });

  it("has them for their own organisation, so the check above can fail", async () => {
    // The control: Northwind's own lists do carry these, so their absence on
    // Eastwind's side means something.
    const users = JSON.stringify(
      (await asNorthwind.get("/api/v1/users?limit=100").expect(200)).body,
    );
    expect(users).toContain(theirs.learnerId);

    const groups = JSON.stringify(
      (await asNorthwind.get("/api/v1/groups").expect(200)).body,
    );
    expect(groups).toContain(theirs.groupId);

    const queue = JSON.stringify(
      (await asNorthwind.get("/api/v1/assignments/grading-queue?limit=100").expect(200))
        .body,
    );
    expect(queue).toContain(theirs.submissionId);

    const certificates = JSON.stringify(
      (await asNorthwind.get("/api/v1/certificates?limit=100").expect(200)).body,
    );
    expect(certificates).toContain(theirs.certificateId);

    const completion = JSON.stringify(
      (await asNorthwind.get("/api/v1/reports/course-completion").expect(200)).body,
    );
    expect(completion).toContain(theirs.courseTitle);

    const progress = JSON.stringify(
      (await asNorthwind.get("/api/v1/reports/learner-progress").expect(200)).body,
    );
    expect(progress).toContain(NORTHWIND_MAIL);

    const marking = (
      await asNorthwind.get("/api/v1/quizzes/marking-queue?limit=100").expect(200)
    ).body as { items: { attemptId: string; answerText: string; courseTitle: string }[] };
    // The written answer made above is there, so the queue is never empty
    // here and its absence on Eastwind's side means something.
    expect(marking.items).toContainEqual(
      expect.objectContaining({
        attemptId: theirs.markingAttemptId,
        answerText: MARKING_ANSWER,
      }),
    );
    // And everything else in it is Northwind's.
    for (const item of marking.items) {
      expect(theirs.courseTitles).toContain(item.courseTitle);
    }
  });
});

/**
 * Writes that link two records, given another organisation's id for one of
 * them. F-23 (COR-67): these used to answer 200 and write the link. Foreign
 * keys do not stop it, because ids are global, and row-level security checks
 * only the row's own `tenant_id` — which is the caller's — so a membership
 * row could join Eastwind's person to Northwind's group.
 *
 * Each must be refused with a 422 that writes nothing, and each has a control
 * beside it doing the same with Eastwind's own records, which must still work.
 *
 * Last in the file on purpose: it gives Eastwind a course, a path, a group and
 * an invited person, and the dashboard check above expects Eastwind to have
 * none of those.
 */
describe("another organisation's record, linked to one of ours", () => {
  const ours = { courseId: "", pathId: "", groupId: "", adminId: "" };
  const theirsToo = { courseId: "", pathId: "" };

  const asEastwindPatch = (url: string) =>
    request(app.getHttpServer())
      .patch(url)
      .set("X-Forwarded-For", newClientIp())
      .set("Host", OTHER_HOST)
      .set("Cookie", eastwindCookie);

  /** No link row anywhere that names Northwind's records under Eastwind. */
  const crossRows = async () => ({
    members: await owner.groupMember.count({
      where: { tenantId: otherTenantId, groupId: theirs.groupId },
    }),
    groupCourses: await owner.groupAutoEnrollCourse.count({
      where: { tenantId: otherTenantId, courseId: theirsToo.courseId },
    }),
    groupPaths: await owner.groupAutoEnrollPath.count({
      where: { tenantId: otherTenantId, pathId: theirsToo.pathId },
    }),
    prerequisites: await owner.coursePrerequisite.count({
      where: { tenantId: otherTenantId, prerequisiteId: theirsToo.courseId },
    }),
    enrolments: await owner.enrollment.count({
      where: { tenantId: otherTenantId, userId: theirs.learnerId },
    }),
  });
  const NONE = {
    members: 0,
    groupCourses: 0,
    groupPaths: 0,
    prerequisites: 0,
    enrolments: 0,
  };

  const saveGroup = (body: {
    groupId: string | null;
    name: string;
    autoEnrollCourseIds: string[];
    autoEnrollPathIds: string[];
  }) => asEastwind.post("/api/v1/groups").send({ description: "", ...body });

  beforeAll(async () => {
    const northwind = await owner.tenant.findFirstOrThrow({
      where: { slug: "northwind" },
      select: { id: true },
    });
    theirsToo.courseId = (
      await owner.course.findFirstOrThrow({
        where: { tenantId: northwind.id, status: "PUBLISHED" },
        select: { id: true },
      })
    ).id;
    theirsToo.pathId = (
      await owner.learningPath.findFirstOrThrow({
        where: { tenantId: northwind.id },
        select: { id: true },
      })
    ).id;

    ours.adminId = (
      await owner.user.findFirstOrThrow({
        where: { tenantId: otherTenantId, email: OTHER_EMAIL },
        select: { id: true },
      })
    ).id;

    const course = await asEastwind
      .post("/api/v1/courses")
      .send({ title: "Eastwind induction", category: "Onboarding", templateId: null })
      .expect(201);
    ours.courseId = course.body.id as string;
    // Published directly: enrolling needs a published course, and publishing
    // through the API needs a finished outline this test has no use for.
    await owner.course.update({
      where: { id: ours.courseId },
      data: { status: "PUBLISHED" },
    });

    const path = await asEastwind
      .post("/api/v1/paths")
      .send({
        pathId: null,
        title: "Eastwind first week",
        description: "",
        courseIds: [ours.courseId],
        enforceOrder: false,
        certificateTemplateId: null,
      })
      .expect(200);
    ours.pathId = path.body.id as string;

    const group = await saveGroup({
      groupId: null,
      name: "Eastwind drivers",
      autoEnrollCourseIds: [],
      autoEnrollPathIds: [],
    }).expect(200);
    ours.groupId = group.body.id as string;
  });

  describe("inviting somebody", () => {
    const invite = (email: string, groupIds: string[]) =>
      asEastwind
        .post("/api/v1/users/invite")
        .send({ emails: [email], role: "LEARNER", groupIds });

    it("into their group is a 422 that invites nobody", async () => {
      const email = "cross-group@eastwind.example";
      const response = await invite(email, [theirs.groupId]).expect(422);
      expect(response.body.code).toBe("VALIDATION_FAILED");

      expect(await owner.user.count({ where: { email } })).toBe(0);
      expect(await crossRows()).toEqual(NONE);
    });

    it("into their group alongside ours is refused as a whole", async () => {
      const email = "cross-group-mixed@eastwind.example";
      await invite(email, [ours.groupId, theirs.groupId]).expect(422);

      expect(await owner.user.count({ where: { email } })).toBe(0);
      expect(await owner.groupMember.count({ where: { groupId: ours.groupId } })).toBe(0);
      expect(await crossRows()).toEqual(NONE);
    });

    it("into our own group still works", async () => {
      const email = "own-group@eastwind.example";
      await invite(email, [ours.groupId]).expect(200);

      const invited = await owner.user.findFirstOrThrow({
        where: { tenantId: otherTenantId, email },
        select: { id: true },
      });
      expect(
        await owner.groupMember.count({
          where: { groupId: ours.groupId, userId: invited.id },
        }),
      ).toBe(1);
    });
  });

  describe("a group's courses and paths", () => {
    it("with their course is a 422 that saves nothing", async () => {
      const response = await saveGroup({
        groupId: ours.groupId,
        name: "Eastwind drivers, renamed",
        autoEnrollCourseIds: [theirsToo.courseId],
        autoEnrollPathIds: [],
      }).expect(422);
      expect(response.body.code).toBe("VALIDATION_FAILED");
      expect(response.body.fieldErrors).toHaveProperty("autoEnrollCourseIds");

      const group = await owner.group.findUniqueOrThrow({
        where: { id: ours.groupId },
        select: { name: true },
      });
      expect(group.name).toBe("Eastwind drivers");
      expect(await crossRows()).toEqual(NONE);
    });

    it("with their path is a 422 that saves nothing", async () => {
      const response = await saveGroup({
        groupId: ours.groupId,
        name: "Eastwind drivers",
        autoEnrollCourseIds: [],
        autoEnrollPathIds: [theirsToo.pathId],
      }).expect(422);
      expect(response.body.fieldErrors).toHaveProperty("autoEnrollPathIds");
      expect(await crossRows()).toEqual(NONE);
    });

    it("on a new group creates no group at all", async () => {
      await saveGroup({
        groupId: null,
        name: "Eastwind cross-org group",
        autoEnrollCourseIds: [theirsToo.courseId],
        autoEnrollPathIds: [theirsToo.pathId],
      }).expect(422);

      expect(
        await owner.group.count({
          where: { tenantId: otherTenantId, name: "Eastwind cross-org group" },
        }),
      ).toBe(0);
      expect(await crossRows()).toEqual(NONE);
    });

    it("with our own course and path still saves", async () => {
      const response = await saveGroup({
        groupId: ours.groupId,
        name: "Eastwind drivers",
        autoEnrollCourseIds: [ours.courseId],
        autoEnrollPathIds: [ours.pathId],
      }).expect(200);

      expect(response.body.autoEnrollCourseIds).toEqual([ours.courseId]);
      expect(response.body.autoEnrollPathIds).toEqual([ours.pathId]);
    });
  });

  describe("a course's prerequisites", () => {
    it("naming their course is a 422 that saves nothing", async () => {
      const response = await asEastwindPatch(`/api/v1/courses/id/${ours.courseId}`)
        .send({ prerequisiteCourseIds: [theirsToo.courseId] })
        .expect(422);
      expect(response.body.fieldErrors).toHaveProperty("prerequisiteCourseIds");
      expect(await crossRows()).toEqual(NONE);
    });
  });

  describe("enrolling people", () => {
    it("naming their person is a 422 that enrols nobody", async () => {
      const response = await asEastwind
        .post("/api/v1/enrollments")
        .send({
          courseIds: [ours.courseId],
          pathIds: [],
          userIds: [theirs.learnerId],
          groupIds: [],
          dueAt: null,
        })
        .expect(422);
      expect(response.body.fieldErrors).toHaveProperty("userIds");
      expect(await crossRows()).toEqual(NONE);
    });

    it("naming their person when publishing and assigning is a 422", async () => {
      await asEastwind
        .post(`/api/v1/courses/id/${ours.courseId}/publish`)
        .send({ assign: { userIds: [theirs.learnerId], groupIds: [], dueAt: null } })
        .expect(422);
      expect(await crossRows()).toEqual(NONE);
    });

    it("naming our own person still works", async () => {
      await asEastwind
        .post("/api/v1/enrollments")
        .send({
          courseIds: [ours.courseId],
          pathIds: [],
          userIds: [ours.adminId],
          groupIds: [],
          dueAt: null,
        })
        .expect(201);

      expect(
        await owner.enrollment.count({
          where: { userId: ours.adminId, courseId: ours.courseId },
        }),
      ).toBe(1);
    });
  });
});
