import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import {
  CertificateVerificationSchema,
  LearningPathSchema,
  NoteSchema,
  PathDetailSchema,
  TenantSchema,
} from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import {
  buildLearningFixture,
  type LearningFixture,
} from "../test/learning-fixture.js";

/**
 * Paths, certificates, notes, notifications and settings.
 *
 * Two themes run through it. Things that belong to one person — notes, an
 * inbox, a certificate — are scoped to them by identity rather than by role,
 * because no role makes somebody else's notes your business. And the public
 * certificate check is the one endpoint here with no session at all, so what
 * it declines to say matters more than what it says.
 */

let app: INestApplication;
let fixture: LearningFixture;
let admin: string;
let ada: string;
let bo: string;
let secondCourseId: string;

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

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  admin = await signIn(fixture.adminEmail);
  ada = await signIn(fixture.learnerEmail);
  bo = await signIn(fixture.otherLearnerEmail);

  // A second course, so a path has more than one step to order.
  const created = await api()
    .post("/api/v1/courses")
    .set("Cookie", admin)
    .send({ title: "Second Course", category: "Compliance", templateId: null })
    .expect(201);

  secondCourseId = created.body.id as string;
});

afterAll(async () => {
  await fixture.cleanUp();
  await app.close();
});

describe("learning paths", () => {
  beforeEach(async () => {
    await fixture.owner.learningPath.deleteMany({
      where: { tenantId: fixture.tenantId },
    });
  });

  async function makePath(enforceOrder: boolean): Promise<string> {
    const response = await api()
      .post("/api/v1/paths")
      .set("Cookie", admin)
      .send({
        pathId: null,
        title: "The Induction Path",
        description: "Everything a new starter needs.",
        courseIds: [fixture.courseId, secondCourseId],
        enforceOrder,
        certificateTemplateId: null,
      })
      .expect(200);

    return LearningPathSchema.parse(response.body).id;
  }

  it("keeps its courses in the order they were given", async () => {
    const id = await makePath(false);

    const response = await api()
      .get(`/api/v1/paths/id/${id}`)
      .set("Cookie", ada)
      .expect(200);

    const detail = PathDetailSchema.parse(response.body);

    // Position in the array is the step number, so order is the whole point.
    expect(detail.steps).toHaveLength(2);
    expect(detail.steps[0]?.course.title).toBe("Fixture Course");
    expect(detail.steps[1]?.course.title).toBe("Second Course");
  });

  it("marks the first unfinished step as the current one", async () => {
    const id = await makePath(false);

    const detail = PathDetailSchema.parse(
      (await api().get(`/api/v1/paths/id/${id}`).set("Cookie", ada).expect(200)).body,
    );

    expect(detail.steps[0]?.status).toBe("CURRENT");
    expect(detail.completedCount).toBe(0);
  });

  it("locks later steps only when the path insists on order", async () => {
    const ordered = await makePath(true);

    const locked = PathDetailSchema.parse(
      (await api().get(`/api/v1/paths/id/${ordered}`).set("Cookie", ada).expect(200))
        .body,
    );

    expect(locked.steps[1]?.status).toBe("LOCKED");

    await fixture.owner.learningPath.deleteMany({
      where: { tenantId: fixture.tenantId },
    });

    const loose = await makePath(false);

    const open = PathDetailSchema.parse(
      (await api().get(`/api/v1/paths/id/${loose}`).set("Cookie", ada).expect(200)).body,
    );

    expect(open.steps[1]?.status).toBe("AVAILABLE");
  });

  it("shows a course's own estimate when nobody is enrolled", async () => {
    // Rather than zero, which on an untouched course reads as "nothing to do".
    const id = await makePath(false);

    const detail = PathDetailSchema.parse(
      (await api().get(`/api/v1/paths/id/${id}`).set("Cookie", bo).expect(200)).body,
    );

    expect(detail.totalMinutesRemaining).toBeGreaterThan(0);
  });

  it("refuses the same course twice", async () => {
    const response = await api()
      .post("/api/v1/paths")
      .set("Cookie", admin)
      .send({
        pathId: null,
        title: "Repeats",
        description: "",
        courseIds: [fixture.courseId, fixture.courseId],
        enforceOrder: false,
        certificateTemplateId: null,
      })
      .expect(409);

    expect(response.body.code).toBe("CONFLICT");
  });

  it("replaces the whole sequence on save rather than appending", async () => {
    const id = await makePath(false);

    const response = await api()
      .post("/api/v1/paths")
      .set("Cookie", admin)
      .send({
        pathId: id,
        title: "The Induction Path",
        description: "Trimmed down.",
        courseIds: [secondCourseId],
        enforceOrder: false,
        certificateTemplateId: null,
      })
      .expect(200);

    expect(LearningPathSchema.parse(response.body).courseIds).toEqual([secondCourseId]);
  });

  it("is readable by a learner but not writable", async () => {
    await api().get("/api/v1/paths").set("Cookie", ada).expect(200);

    await api()
      .post("/api/v1/paths")
      .set("Cookie", ada)
      .send({
        pathId: null,
        title: "Not allowed",
        description: "",
        courseIds: [],
        enforceOrder: false,
        certificateTemplateId: null,
      })
      .expect(403);
  });
});

describe("certificates", () => {
  let certificateId: string;
  let code: string;

  beforeEach(async () => {
    await fixture.owner.certificate.deleteMany({ where: { tenantId: fixture.tenantId } });
    await fixture.owner.certificateTemplate.deleteMany({
      where: { tenantId: fixture.tenantId },
    });

    const template = await fixture.owner.certificateTemplate.create({
      data: {
        tenantId: fixture.tenantId,
        name: "Plain",
        backgroundUrl: null,
        fields: [],
        expiresAfterDays: null,
      },
      select: { id: true },
    });

    const ada = await fixture.owner.user.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, email: fixture.learnerEmail },
      select: { id: true },
    });

    code = "CL-TEST-0001";

    const certificate = await fixture.owner.certificate.create({
      data: {
        tenantId: fixture.tenantId,
        userId: ada.id,
        courseId: fixture.courseId,
        pathId: null,
        templateId: template.id,
        title: "Fixture Course",
        learnerName: "Ada Fixture",
        verificationCode: code,
        expiresAt: null,
      },
      select: { id: true },
    });

    certificateId = certificate.id;
  });

  it("is listed for the person who earned it", async () => {
    const response = await api()
      .get("/api/v1/certificates/mine")
      .set("Cookie", ada)
      .expect(200);

    expect(response.body).toHaveLength(1);
    expect(response.body[0].verificationCode).toBe(code);
  });

  it("is not listed for anybody else", async () => {
    const response = await api()
      .get("/api/v1/certificates/mine")
      .set("Cookie", bo)
      .expect(200);

    expect(response.body).toEqual([]);
  });

  it("is not openable by another learner", async () => {
    // A 404 rather than a 403: whether somebody else holds a certificate is
    // not a fact Bo is entitled to have confirmed.
    await api()
      .get(`/api/v1/certificates/${certificateId}`)
      .set("Cookie", bo)
      .expect(404);
  });

  it("verifies publicly, with no session at all", async () => {
    const response = await api().get(`/api/v1/certificates/verify/${code}`).expect(200);

    const result = CertificateVerificationSchema.parse(response.body);

    expect(result.result).toBe("VALID");
    if (result.result === "VALID") {
      expect(result.learnerName).toBe("Ada Fixture");
      expect(result.organizationName).toBe("Fixture Academy");
    }
  });

  it("tells a public visitor nothing beyond those five fields", async () => {
    /*
     * The SECURITY DEFINER function returns named columns, and this is the
     * assertion that would notice if somebody widened them. A verification
     * code must not become a way to enumerate an organisation's learners.
     */
    const response = await api().get(`/api/v1/certificates/verify/${code}`).expect(200);

    expect(Object.keys(response.body).sort()).toEqual([
      "expiresAt",
      "issuedAt",
      "learnerName",
      "organizationName",
      "result",
      "title",
    ]);
  });

  it("reports an unknown code as not found", async () => {
    const response = await api()
      .get("/api/v1/certificates/verify/CL-ZZZZ-ZZZZ")
      .expect(200);

    expect(response.body.result).toBe("NOT_FOUND");
  });

  it("reports a lapsed one as expired rather than invalid", async () => {
    await fixture.owner.certificate.update({
      where: { id: certificateId },
      data: {
        issuedAt: new Date("2024-01-01"),
        expiresAt: new Date("2025-01-01"),
      },
    });

    const response = await api().get(`/api/v1/certificates/verify/${code}`).expect(200);

    // Expired is a different answer from never existed: the qualification was
    // real, it has simply lapsed.
    expect(response.body.result).toBe("EXPIRED");
  });

  describe("revoking one", () => {
    it("stops it verifying", async () => {
      await api()
        .delete(`/api/v1/certificates/${certificateId}`)
        .set("Cookie", admin)
        .expect(204);

      const response = await api().get(`/api/v1/certificates/verify/${code}`).expect(200);

      // Reported as unknown rather than as revoked. Somebody checking a claim
      // does not need to be told which kind of nothing they found.
      expect(response.body.result).toBe("NOT_FOUND");
    });

    it("keeps the row, because that is what an auditor asks about", async () => {
      await api()
        .delete(`/api/v1/certificates/${certificateId}`)
        .set("Cookie", admin)
        .expect(204);

      const row = await fixture.owner.certificate.findUnique({
        where: { id: certificateId },
        select: { revokedAt: true },
      });

      expect(row).not.toBeNull();
      expect(row?.revokedAt).not.toBeNull();
    });

    it("takes it out of the learner's list", async () => {
      await api()
        .delete(`/api/v1/certificates/${certificateId}`)
        .set("Cookie", admin)
        .expect(204);

      const response = await api()
        .get("/api/v1/certificates/mine")
        .set("Cookie", ada)
        .expect(200);

      expect(response.body).toEqual([]);
    });

    it("is refused to a learner, even their own", async () => {
      await api()
        .delete(`/api/v1/certificates/${certificateId}`)
        .set("Cookie", ada)
        .expect(403);
    });

    it("answers the same way when it has already gone", async () => {
      await api()
        .delete(`/api/v1/certificates/${certificateId}`)
        .set("Cookie", admin)
        .expect(204);

      await api()
        .delete(`/api/v1/certificates/${certificateId}`)
        .set("Cookie", admin)
        .expect(404);
    });
  });
});

describe("notes", () => {
  beforeEach(async () => {
    await fixture.owner.note.deleteMany({ where: { tenantId: fixture.tenantId } });
  });

  async function write(cookie: string, body: string): Promise<string> {
    const response = await api()
      .post("/api/v1/notes")
      .set("Cookie", cookie)
      .send({ unitId: fixture.textUnitId, body, positionSeconds: null })
      .expect(201);

    return NoteSchema.parse(response.body).id;
  }

  it("records which course the lesson belongs to, without being told", async () => {
    // The course a lesson is in is not the client's to assert.
    const id = await write(ada, "Something worth remembering.");

    const note = await fixture.owner.note.findUniqueOrThrow({
      where: { id },
      select: { courseId: true },
    });

    expect(note.courseId).toBe(fixture.courseId);
  });

  it("is private to whoever wrote it", async () => {
    await write(ada, "Ada's note.");

    const theirs = await api().get("/api/v1/notes").set("Cookie", bo).expect(200);
    expect(theirs.body).toEqual([]);

    const mine = await api().get("/api/v1/notes").set("Cookie", ada).expect(200);
    expect(mine.body).toHaveLength(1);
  });

  it("cannot be edited by somebody else", async () => {
    // Row-level security keeps one organisation out of another's data, and
    // says nothing about one colleague and the next.
    const id = await write(ada, "Mine.");

    await api()
      .patch(`/api/v1/notes/${id}`)
      .set("Cookie", bo)
      .send({ body: "Not yours to change." })
      .expect(403);
  });

  it("cannot be deleted by somebody else", async () => {
    const id = await write(ada, "Also mine.");
    await api().delete(`/api/v1/notes/${id}`).set("Cookie", bo).expect(403);
  });

  it("carries enough context to find the lesson again", async () => {
    await write(ada, "A note with somewhere to go back to.");

    const response = await api().get("/api/v1/notes").set("Cookie", ada).expect(200);

    expect(response.body[0].courseTitle).toBe("Fixture Course");
    expect(response.body[0].courseSlug).toBe("fixture-course");
    expect(response.body[0].unitTitle).toBe("Read this");
  });

  it("lists a lesson's notes oldest first, alongside the lesson", async () => {
    await write(ada, "First thought.");
    await write(ada, "Second thought.");

    const response = await api()
      .get(`/api/v1/notes/unit/${fixture.textUnitId}`)
      .set("Cookie", ada)
      .expect(200);

    expect(response.body.map((note: { body: string }) => note.body)).toEqual([
      "First thought.",
      "Second thought.",
    ]);
  });
});

describe("notifications", () => {
  beforeEach(async () => {
    await fixture.owner.notification.deleteMany({
      where: { tenantId: fixture.tenantId },
    });

    const adaRow = await fixture.owner.user.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, email: fixture.learnerEmail },
      select: { id: true },
    });

    await fixture.owner.notification.createMany({
      data: [1, 2, 3].map((n) => ({
        userId: adaRow.id,
        tenantId: fixture.tenantId,
        type: "COURSE_ASSIGNED" as const,
        title: `Notification ${String(n)}`,
        body: "You have been enrolled on something.",
        href: "/learn",
        readAt: null,
      })),
    });
  });

  it("counts the unread ones for the bell", async () => {
    const response = await api()
      .get("/api/v1/notifications/unread-count")
      .set("Cookie", ada)
      .expect(200);

    expect(response.body).toBe(3);
  });

  it("counts nobody else's", async () => {
    const response = await api()
      .get("/api/v1/notifications/unread-count")
      .set("Cookie", bo)
      .expect(200);

    expect(response.body).toBe(0);
  });

  it("marks one read", async () => {
    const list = await api().get("/api/v1/notifications").set("Cookie", ada).expect(200);
    const id = list.body[0].id as string;

    const response = await api()
      .post(`/api/v1/notifications/${id}/read`)
      .set("Cookie", ada)
      .expect(200);

    expect(response.body.readAt).not.toBeNull();

    const count = await api()
      .get("/api/v1/notifications/unread-count")
      .set("Cookie", ada)
      .expect(200);

    expect(count.body).toBe(2);
  });

  it("does not fail when the same one is marked twice", async () => {
    // A second click on a slow connection should not produce an error.
    const list = await api().get("/api/v1/notifications").set("Cookie", ada).expect(200);
    const id = list.body[0].id as string;

    await api().post(`/api/v1/notifications/${id}/read`).set("Cookie", ada).expect(200);
    await api().post(`/api/v1/notifications/${id}/read`).set("Cookie", ada).expect(200);
  });

  it("refuses to mark somebody else's", async () => {
    const list = await api().get("/api/v1/notifications").set("Cookie", ada).expect(200);
    const id = list.body[0].id as string;

    await api().post(`/api/v1/notifications/${id}/read`).set("Cookie", bo).expect(404);
  });

  it("clears the lot", async () => {
    await api().post("/api/v1/notifications/read-all").set("Cookie", ada).expect(204);

    const count = await api()
      .get("/api/v1/notifications/unread-count")
      .set("Cookie", ada)
      .expect(200);

    expect(count.body).toBe(0);
  });
});

describe("settings", () => {
  it("is readable by anybody signed in, because it carries the branding", async () => {
    // A permission here would hide an organisation's own identity from its
    // learners — the logo and colour every screen draws itself with.
    const response = await api().get("/api/v1/settings").set("Cookie", ada).expect(200);

    expect(TenantSchema.parse(response.body).name).toBe("Fixture Academy");
  });

  it("is not writable without the permission", async () => {
    await api()
      .patch("/api/v1/settings")
      .set("Cookie", ada)
      .send({ name: "Renamed by a learner" })
      .expect(403);
  });

  it("changes only what it was sent", async () => {
    const response = await api()
      .patch("/api/v1/settings")
      .set("Cookie", admin)
      .send({ brandColor: "#2f4fb8" })
      .expect(200);

    const tenant = TenantSchema.parse(response.body);

    expect(tenant.brandColor).toBe("#2f4fb8");
    // Untouched, because leaving a field out means unchanged.
    expect(tenant.name).toBe("Fixture Academy");
  });

  it("tells null and absent apart", async () => {
    await api()
      .patch("/api/v1/settings")
      .set("Cookie", admin)
      .send({ logoUrl: "https://example.com/logo.svg" })
      .expect(200);

    const cleared = await api()
      .patch("/api/v1/settings")
      .set("Cookie", admin)
      .send({ logoUrl: null })
      .expect(200);

    /*
     * The distinction the contract spells out: absent means unchanged, null
     * means clear it. An organisation has to be able to take its logo down as
     * well as put one up.
     */
    expect(TenantSchema.parse(cleared.body).logoUrl).toBeNull();
  });

  it("rejects a colour that is not one", async () => {
    const response = await api()
      .patch("/api/v1/settings")
      .set("Cookie", admin)
      .send({ brandColor: "not-a-colour" })
      .expect(422);

    expect(response.body.fieldErrors.brandColor[0]).toContain("six-digit hex");
  });
});
