import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { type Prisma } from "@corelearn/database";
import {
  AdminDashboardSchema,
  CertificateRowSchema,
  CertificateVerificationSchema,
} from "@corelearn/contracts";

import { MAIL_TRANSPORT, type MemoryTransport } from "../mail/transport.js";
import { DeliveryService } from "../notify/delivery.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";
import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";
import { CourseFinish } from "./course-finish.service.js";
import { EnrollmentRollup } from "./rollup.service.js";

/**
 * Earning a certificate again, once the last one has been revoked, has expired
 * (F-08, DECISIONS 312) or is about to (DECISIONS 325).
 *
 * Any certificate at all used to stop another being issued, so somebody whose
 * certificate had lapsed could take the course again, as the reminder email
 * tells them to, and be given nothing.
 */

let app: INestApplication;
let fixture: LearningFixture;
let mail: MemoryTransport;
let ada: string;
let eve: string;
let adaId: string;
let templateId: string;

type Lesson = { courseId: string; unitId: string };
/** Two courses of one short reading each, which is all finishing needs. */
let first: Lesson;
let second: Lesson;
/** One whose certificate lasts 14 days, so it is always inside the 30-day window. */
let brief: Lesson;
let briefTemplateId: string;

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  const at = <T extends request.Test>(test: T) =>
    test.set("X-Forwarded-For", ip).set("Host", fixture.host);
  return {
    get: (url: string) => at(agent.get(url)),
    post: (url: string) => at(agent.post(url)),
    delete: (url: string) => at(agent.delete(url)),
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

async function shortCourse(
  title: string,
  certificateTemplateId = templateId,
): Promise<Lesson> {
  const course = await fixture.owner.course.create({
    data: {
      tenantId: fixture.tenantId,
      title,
      slug: title.toLowerCase().replaceAll(" ", "-"),
      summary: "Exists to be finished again.",
      description: "",
      coverImageUrl: null,
      category: "Compliance",
      status: "PUBLISHED",
      visibility: "CATALOG",
      estimatedMinutes: 5,
      unitCount: 1,
      completionRule: "ALL_UNITS",
      certificateTemplateId,
      dueInDays: null,
      sections: { create: { tenantId: fixture.tenantId, title: "Only", order: 0 } },
    },
    select: { id: true, sections: { select: { id: true } } },
  });
  const unit = await fixture.owner.unit.create({
    data: {
      tenantId: fixture.tenantId,
      sectionId: course.sections[0]!.id,
      title: `${title} lesson`,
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
  return { courseId: course.id, unitId: unit.id };
}

async function enrolmentOn(lesson: Lesson): Promise<string> {
  const row = await fixture.owner.enrollment.findUniqueOrThrow({
    where: { userId_courseId: { userId: adaId, courseId: lesson.courseId } },
    select: { id: true },
  });
  return row.id;
}

/** Ada finishes the course; the answer is what the player is told. */
async function finish(
  lesson: Lesson,
): Promise<{ completion: { certificateId: string | null } | null }> {
  const response = await api()
    .post("/api/v1/progress/complete")
    .set("Cookie", ada)
    .send({
      enrollmentId: await enrolmentOn(lesson),
      unitId: lesson.unitId,
      completed: true,
    })
    .expect(200);
  return response.body as { completion: { certificateId: string | null } | null };
}

/** What an administrator does so that somebody can take a course again. */
async function reset(lesson: Lesson): Promise<void> {
  await api()
    .post(`/api/v1/enrollments/${await enrolmentOn(lesson)}/reset`)
    .set("Cookie", eve)
    .expect(200);
}

async function retake(lesson: Lesson) {
  await reset(lesson);
  return finish(lesson);
}

async function revoke(certificateId: string): Promise<void> {
  await api()
    .delete(`/api/v1/certificates/${certificateId}`)
    .set("Cookie", eve)
    .expect(204);
}

/**
 * Lets time go by: everything finished and issued so far happened that many days
 * earlier. The template's certificates last 365.
 */
async function daysPass(days: number): Promise<void> {
  const { owner, tenantId } = fixture;
  await owner.$executeRaw`
    UPDATE certificates
    SET issued_at = issued_at - make_interval(days => ${days}::int),
        expires_at = expires_at - make_interval(days => ${days}::int)
    WHERE tenant_id = ${tenantId}`;
  await owner.$executeRaw`
    UPDATE enrollments
    SET completed_at = completed_at - make_interval(days => ${days}::int)
    WHERE tenant_id = ${tenantId}`;
}

/** Ada's, oldest first, revoked and expired ones included. */
function certificates(of: { courseId: string } | { pathId: string }) {
  return fixture.owner.certificate.findMany({
    where: { userId: adaId, ...of },
    orderBy: { issuedAt: "asc" },
  });
}

async function verify(code: string) {
  const response = await api().get(`/api/v1/certificates/verify/${code}`).expect(200);
  return CertificateVerificationSchema.parse(response.body).result;
}

async function savePath(
  pathId: string | null = null,
  certificateTemplateId = templateId,
): Promise<string> {
  const response = await api()
    .post("/api/v1/paths")
    .set("Cookie", eve)
    .send({
      pathId,
      title: "Renewal path",
      description: "",
      courseIds: [first.courseId, second.courseId],
      enforceOrder: false,
      certificateTemplateId,
    })
    .expect((res) => {
      expect([200, 201]).toContain(res.status);
    });
  return response.body.id as string;
}

/** What an administrator is told is expiring soon: the list, and the count that links to it. */
async function expiringSoon(): Promise<{ ids: string[]; card: number }> {
  const list = await api()
    .get("/api/v1/certificates?state=expiring")
    .set("Cookie", eve)
    .expect(200);
  const dashboard = await api()
    .get("/api/v1/reports/dashboard")
    .set("Cookie", eve)
    .expect(200);
  return {
    ids: CertificateRowSchema.array()
      .parse(list.body.items)
      .map((row) => row.certificate.id),
    card:
      AdminDashboardSchema.parse(dashboard.body).actions.find(
        (action) => action.kind === "EXPIRING_CERTIFICATES",
      )?.count ?? 0,
  };
}

/** As a job runs: for the organisation, with nobody signed in. */
function inTenant<T>(work: () => Promise<T>): Promise<T> {
  return app.get(RequestContext).run(
    {
      tenant: { id: fixture.tenantId, slug: "fixture-academy", name: "Fixture Academy" },
      session: null,
    },
    work,
  );
}

/**
 * Runs the same work in two transactions that overlap: neither goes on from its
 * first `findMany` on `model` until the other has done the same.
 */
async function twiceAtOnce(
  model: "unit" | "certificate",
  work: (tx: Prisma.TransactionClient) => Promise<unknown>,
): Promise<void> {
  let read = 0;
  let release: (() => void) | undefined;
  const bothHaveRead = new Promise<void>((resolve) => {
    release = resolve;
  });

  const overlapping = (tx: Prisma.TransactionClient) =>
    new Proxy(tx, {
      get(client, name) {
        const delegate = Reflect.get(client, name) as Record<string, unknown>;
        if (name !== model) return delegate;
        return new Proxy(delegate, {
          get(rows, method) {
            const query = Reflect.get(rows, method) as (
              args: unknown,
            ) => Promise<unknown>;
            if (method !== "findMany") return query;
            return async (args: unknown) => {
              const found = await query(args);
              read += 1;
              if (read === 2) release?.();
              await bothHaveRead;
              return found;
            };
          },
        });
      },
    });

  const once = () => app.get(PrismaService).transaction((tx) => work(overlapping(tx)));
  await inTenant(() => Promise.all([once(), once()]));
}

/** Sends what is queued, as the job would, and returns the emails about it. */
async function certificateEmails(title: string): Promise<string[]> {
  await inTenant(() => app.get(DeliveryService).deliverQueued());
  return mail.sent
    .filter(
      (email) => email.text.includes("/certificates/") && email.text.includes(title),
    )
    .map((email) => email.text);
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  mail = app.get<MemoryTransport>(MAIL_TRANSPORT);
  ada = await signIn(fixture.learnerEmail);
  eve = await signIn(fixture.adminEmail);
  adaId = (
    await fixture.owner.user.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, email: fixture.learnerEmail },
    })
  ).id;

  const template = await fixture.owner.certificateTemplate.create({
    data: {
      tenantId: fixture.tenantId,
      name: "Yearly",
      fields: [],
      expiresAfterDays: 365,
    },
  });
  templateId = template.id;
  const briefTemplate = await fixture.owner.certificateTemplate.create({
    data: {
      tenantId: fixture.tenantId,
      name: "Fortnightly",
      fields: [],
      expiresAfterDays: 14,
    },
  });
  briefTemplateId = briefTemplate.id;
  first = await shortCourse("First course");
  second = await shortCourse("Second course");
  brief = await shortCourse("Brief course", briefTemplateId);
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(async () => {
  const where = { tenantId: fixture.tenantId };
  await fixture.owner.emailDelivery.deleteMany({ where });
  await fixture.owner.certificate.deleteMany({ where });
  await fixture.owner.learningPath.deleteMany({ where });
  await fixture.owner.enrollment.deleteMany({ where });
  await fixture.owner.pointsEvent.deleteMany({ where });
  mail.sent.length = 0;
  for (const lesson of [first, second, brief]) {
    await api()
      .post(`/api/v1/enrollments/self/${lesson.courseId}`)
      .set("Cookie", ada)
      .expect(200);
  }
});

describe("a course's certificate", () => {
  it("is earned again after it was revoked", async () => {
    await finish(first);
    const [old] = await certificates({ courseId: first.courseId });
    await revoke(old!.id);

    const { completion } = await retake(first);

    const held = await certificates({ courseId: first.courseId });
    expect(held).toHaveLength(2);
    // The old one is kept as it was, and its code still finds nothing.
    expect(held[0]).toMatchObject({
      id: old!.id,
      verificationCode: old!.verificationCode,
    });
    expect(held[0]!.revokedAt).not.toBeNull();
    expect(await verify(old!.verificationCode)).toBe("NOT_FOUND");
    // The new one has its own, and is the one the celebration opens.
    expect(held[1]!.verificationCode).not.toBe(old!.verificationCode);
    expect(await verify(held[1]!.verificationCode)).toBe("VALID");
    expect(completion?.certificateId).toBe(held[1]!.id);
  });

  it("is earned again after it expired, and emailed", async () => {
    await finish(first);
    const [old] = await certificates({ courseId: first.courseId });
    expect(await certificateEmails("First course")).toHaveLength(1);
    await daysPass(366);

    const { completion } = await retake(first);

    const held = await certificates({ courseId: first.courseId });
    expect(held).toHaveLength(2);
    expect(await verify(old!.verificationCode)).toBe("EXPIRED");
    expect(await verify(held[1]!.verificationCode)).toBe("VALID");
    expect(completion?.certificateId).toBe(held[1]!.id);

    const emails = await certificateEmails("First course");
    expect(emails).toHaveLength(2);
    expect(emails[1]).toContain(`/certificates/${held[1]!.id}`);
  });

  // The fixture organisation reminds people 30 days before.
  it("is earned again in the days it is about to expire, and emailed", async () => {
    await finish(first);
    const [old] = await certificates({ courseId: first.courseId });
    expect(await certificateEmails("First course")).toHaveLength(1);
    await daysPass(336);

    const { completion } = await retake(first);

    const held = await certificates({ courseId: first.courseId });
    expect(held).toHaveLength(2);
    // A year from today, not from when the old one would have run out.
    const daysLeft = (held[1]!.expiresAt!.getTime() - Date.now()) / 86_400_000;
    expect(Math.round(daysLeft)).toBe(365);
    // The old one is left as it was, and both answer until it runs out.
    expect(held[0]!.id).toBe(old!.id);
    expect(await verify(old!.verificationCode)).toBe("VALID");
    expect(await verify(held[1]!.verificationCode)).toBe("VALID");
    expect(completion?.certificateId).toBe(held[1]!.id);
    expect(await certificateEmails("First course")).toHaveLength(2);
  });

  it("is not earned again a day before that", async () => {
    await finish(first);
    await daysPass(334);
    await retake(first);

    expect(await certificates({ courseId: first.courseId })).toHaveLength(1);
  });

  it("stops being expiring soon once it is renewed, unless the new one is revoked", async () => {
    await finish(first);
    await daysPass(340);
    const [old] = await certificates({ courseId: first.courseId });
    expect(await expiringSoon()).toEqual({ ids: [old!.id], card: 1 });

    await retake(first);
    expect(await expiringSoon()).toEqual({ ids: [], card: 0 });

    await revoke((await certificates({ courseId: first.courseId }))[1]!.id);
    expect(await expiringSoon()).toEqual({ ids: [old!.id], card: 1 });
  });

  it("is issued once when two writes finish the course at once, however short it lasts", async () => {
    const enrollmentId = await enrolmentOn(brief);
    await fixture.owner.unitProgress.create({
      data: {
        enrollmentId,
        unitId: brief.unitId,
        tenantId: fixture.tenantId,
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });

    // Each reads the enrolment as unfinished before either writes it.
    await twiceAtOnce("unit", (tx) =>
      app.get(EnrollmentRollup).recompute(tx, enrollmentId),
    );

    expect(await certificates({ courseId: brief.courseId })).toHaveLength(1);
    // Nor is the course finished, and paid for in points, more than once.
    expect(
      await fixture.owner.pointsEvent.count({
        where: { userId: adaId, reason: "COURSE_COMPLETED" },
      }),
    ).toBe(1);
  });

  it("is not issued twice while the first has longer left than that", async () => {
    await finish(first);
    const { completion } = await retake(first);

    const held = await certificates({ courseId: first.courseId });
    expect(held).toHaveLength(1);
    expect(completion?.certificateId).toBe(held[0]!.id);
    expect(await certificateEmails("First course")).toHaveLength(1);
  });

  it("is issued once when two finishes arrive together", async () => {
    await finish(first);
    await daysPass(366);
    await reset(first);

    await Promise.all([finish(first), finish(first), finish(first)]);

    expect(await certificates({ courseId: first.courseId })).toHaveLength(2);
  });
});

describe("a path's certificate", () => {
  async function earn(): Promise<string> {
    const pathId = await savePath();
    await finish(first);
    await finish(second);
    expect(await certificates({ pathId })).toHaveLength(1);
    return pathId;
  }

  it("is not given back when the path is saved after a revoke", async () => {
    const pathId = await earn();
    await revoke((await certificates({ pathId }))[0]!.id);

    await savePath(pathId);

    expect(await certificates({ pathId })).toHaveLength(1);
  });

  it("is earned again after a revoke once every course is finished again", async () => {
    const pathId = await earn();
    const [old] = await certificates({ pathId });
    await revoke(old!.id);

    // One course of the two is not the path completed again.
    await retake(first);
    expect(await certificates({ pathId })).toHaveLength(1);

    await retake(second);
    const held = await certificates({ pathId });
    expect(held).toHaveLength(2);
    expect(await verify(old!.verificationCode)).toBe("NOT_FOUND");
    expect(await verify(held[1]!.verificationCode)).toBe("VALID");
    expect(await certificateEmails("Renewal path")).toHaveLength(1);
  });

  it("does not count courses finished again before the revoke", async () => {
    const pathId = await earn();
    await retake(first);
    await retake(second);
    await revoke((await certificates({ pathId }))[0]!.id);

    await savePath(pathId);
    expect(await certificates({ pathId })).toHaveLength(1);
  });

  it("is earned again after it expired, counting a course retaken just before", async () => {
    const pathId = await earn();
    const [old] = await certificates({ pathId });
    // The reminder comes before the expiry, so the first course is retaken then.
    await daysPass(364);
    await retake(first);
    await daysPass(2);
    await savePath(pathId);
    expect(await certificates({ pathId })).toHaveLength(1);

    await retake(second);

    const held = await certificates({ pathId });
    expect(held).toHaveLength(2);
    expect(await verify(old!.verificationCode)).toBe("EXPIRED");
    expect(await verify(held[1]!.verificationCode)).toBe("VALID");
  });

  it("is earned again in the days it is about to expire, once every course is", async () => {
    const pathId = await earn();
    await daysPass(340);

    // Nothing has been finished again, so saving the path gives nobody another.
    await savePath(pathId);
    expect(await certificates({ pathId })).toHaveLength(1);

    await retake(first);
    expect(await certificates({ pathId })).toHaveLength(1);

    await retake(second);
    const held = await certificates({ pathId });
    expect(held).toHaveLength(2);
    expect(await verify(held[0]!.verificationCode)).toBe("VALID");
    expect(await verify(held[1]!.verificationCode)).toBe("VALID");

    // And once only, however often the path is saved after that.
    await savePath(pathId);
    expect(await certificates({ pathId })).toHaveLength(2);
  });

  it("is issued once when two saves give it out at once, however short it lasts", async () => {
    await finish(first);
    await finish(second);
    const pathId = await savePath(null, briefTemplateId);
    await fixture.owner.certificate.deleteMany({ where: { pathId } });

    // Each reads that nobody has had one before either issues it.
    await twiceAtOnce("certificate", (tx) =>
      app.get(CourseFinish).awardPath(tx, { pathId, now: new Date() }),
    );

    expect(await certificates({ pathId })).toHaveLength(1);
  });

  it("is not issued twice while the first has longer left than that", async () => {
    const pathId = await earn();
    await retake(first);
    await retake(second);
    await savePath(pathId);

    expect(await certificates({ pathId })).toHaveLength(1);
  });

  it("is issued once when its last two courses are finished together", async () => {
    // Several times over, because it is a race: neither finish may miss the
    // other's course, and the two may not both issue.
    for (let round = 0; round < 5; round += 1) {
      const pathId = await savePath();
      await Promise.all([finish(first), finish(second)]);
      expect(await certificates({ pathId })).toHaveLength(1);

      await fixture.owner.learningPath.delete({ where: { id: pathId } });
      await reset(first);
      await reset(second);
    }
  });
});
