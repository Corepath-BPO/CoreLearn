import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";

import {
  MAIL_TRANSPORT,
  type MemoryTransport,
  type OutgoingEmail,
} from "../mail/transport.js";
import { RequestContext } from "../tenancy/request-context.js";
import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";
import { DeliveryService } from "./delivery.service.js";
import { RemindersService } from "./reminders.service.js";

/**
 * Notifications and email, end to end through the API.
 *
 * The transport is the in-memory one and the queue is off, so a test sends
 * what is queued by calling the delivery service itself, and then reads the
 * email the way a person would — including following the link in it. That
 * last part is the point: an invitation email whose link does not accept the
 * invitation is the bug this milestone exists to not have.
 */

let app: INestApplication;
let fixture: LearningFixture;
let mail: MemoryTransport;
let admin: string;

const DAY_MS = 86_400_000;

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

async function signIn(email: string, password = DEMO_PASSWORD): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

/** Run something as the scheduler would: in the fixture tenant, with no session. */
function inTenant<T>(work: () => Promise<T>): Promise<T> {
  return app.get(RequestContext).run(
    {
      tenant: { id: fixture.tenantId, slug: "fixture-academy", name: "Fixture Academy" },
      session: null,
    },
    work,
  );
}

/** What the queue would do: send everything that is waiting. */
function sendQueued(): Promise<number> {
  return inTenant(() => app.get(DeliveryService).deliverQueued());
}

function linkIn(email: OutgoingEmail, path: string): string {
  const match = new RegExp(`https?://[^\\s"<]*${path}[^\\s"<]*`).exec(email.text);
  if (!match) throw new Error(`No ${path} link in:\n${email.text}`);
  return match[0];
}

/** A learner of our own, so these tests do not depend on what the fixture enrolled. */
let personCounter = 0;
async function newLearner(
  overrides: Partial<{
    notifyCourseAssigned: boolean;
    notifyOverdue: boolean;
    status: "ACTIVE" | "DEACTIVATED";
  }> = {},
) {
  personCounter += 1;
  return fixture.owner.user.create({
    data: {
      tenantId: fixture.tenantId,
      email: `notify-${String(personCounter)}-${String(Date.now())}@fixture.example`,
      firstName: "Nia",
      lastName: "Okafor",
      avatarUrl: null,
      passwordHash: null,
      role: "LEARNER",
      status: overrides.status ?? "ACTIVE",
      department: null,
      location: null,
      hireDate: null,
      reduceMotion: false,
      theme: "system",
      leaderboardOptIn: true,
      notifyCourseAssigned: overrides.notifyCourseAssigned ?? true,
      notifyDueSoon: true,
      notifyOverdue: overrides.notifyOverdue ?? true,
      notifySubmissionGraded: true,
      notifyCertificateEarned: true,
      notifyWeeklySummary: true,
      lastActiveAt: null,
    },
    select: { id: true, email: true },
  });
}

async function enrol(
  userId: string,
  values: { status?: "NOT_STARTED" | "IN_PROGRESS" | "COMPLETED"; dueAt: Date | null },
) {
  return fixture.owner.enrollment.create({
    data: {
      tenantId: fixture.tenantId,
      userId,
      courseId: fixture.courseId,
      source: "MANUAL",
      status: values.status ?? "IN_PROGRESS",
      progressPercent: 40,
      minutesRemaining: 25,
      unitsRemaining: 2,
      dueAt: values.dueAt,
    },
    select: { id: true },
  });
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  mail = app.get<MemoryTransport>(MAIL_TRANSPORT);
  admin = await signIn(fixture.adminEmail);
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(() => {
  mail.clear();
});

describe("an invitation", () => {
  it("is sent, and its link accepts the invitation", async () => {
    const address = `invitee-${String(Date.now())}@fixture.example`;

    await api()
      .post("/api/v1/users/invite")
      .set("Cookie", admin)
      .send({ emails: [address], role: "LEARNER", groupIds: [] })
      .expect(200);

    // Queued with the invitation, not sent by the request.
    expect(mail.sent).toHaveLength(0);
    await sendQueued();

    const [email] = mail.to(address);
    expect(email?.subject).toBe("You're invited to Fixture Academy");

    const token = linkIn(email!, "/invite/").split("/invite/")[1]!;

    await api().get(`/api/v1/auth/invite/${token}`).expect(200);
    await api()
      .post("/api/v1/auth/invite/accept")
      .send({
        token,
        firstName: "Ines",
        lastName: "Moreau",
        password: "a-perfectly-long-password",
        confirmPassword: "a-perfectly-long-password",
      })
      .expect(200);
  });

  it("keeps no working link anywhere but the email", async () => {
    // The request stores a placeholder hash; the job mints the real token and
    // replaces it. So the hash the invitation was created with never opens
    // anything, and the delivery row has nothing in it that could.
    const address = `invitee-hash-${String(Date.now())}@fixture.example`;

    await api()
      .post("/api/v1/users/invite")
      .set("Cookie", admin)
      .send({ emails: [address], role: "LEARNER", groupIds: [] })
      .expect(200);

    const before = await fixture.owner.invite.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, email: address },
      select: { id: true, tokenHash: true },
    });

    await sendQueued();

    const after = await fixture.owner.invite.findUniqueOrThrow({
      where: { id: before.id },
      select: { tokenHash: true },
    });
    expect(after.tokenHash).not.toBe(before.tokenHash);

    const delivery = await fixture.owner.emailDelivery.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, subjectId: before.id },
    });
    expect(delivery.status).toBe("SENT");
    expect(JSON.stringify(delivery)).not.toMatch(/token/i);
  });
});

describe("a password reset", () => {
  it("is sent, and its link sets the new password", async () => {
    const person = await newLearner();
    await fixture.owner.user.update({
      where: { id: person.id },
      data: {
        passwordHash: (
          await fixture.owner.user.findFirstOrThrow({
            where: { tenantId: fixture.tenantId, email: fixture.learnerEmail },
            select: { passwordHash: true },
          })
        ).passwordHash,
      },
    });

    await api()
      .post("/api/v1/auth/forgot-password")
      .send({ email: person.email })
      .expect(204);
    await sendQueued();

    const [email] = mail.to(person.email);
    expect(email?.subject).toBe("Reset your Fixture Academy password");

    const token = new URL(linkIn(email!, "/reset-password")).searchParams.get("token");
    await api()
      .post("/api/v1/auth/reset-password")
      .send({
        token,
        password: "a-brand-new-long-password",
        confirmPassword: "a-brand-new-long-password",
      })
      .expect(204);

    await signIn(person.email, "a-brand-new-long-password");
  });

  it("records nothing for an address that has no account", async () => {
    const before = await fixture.owner.emailDelivery.count({
      where: { tenantId: fixture.tenantId },
    });

    await api()
      .post("/api/v1/auth/forgot-password")
      .send({ email: "nobody-here@fixture.example" })
      .expect(204);

    await expect(
      fixture.owner.emailDelivery.count({ where: { tenantId: fixture.tenantId } }),
    ).resolves.toBe(before);
  });
});

describe("being enrolled on a course", () => {
  it("puts a notification in the bell and an email in the inbox", async () => {
    const person = await newLearner();

    await api()
      .post("/api/v1/enrollments")
      .set("Cookie", admin)
      .send({
        courseIds: [fixture.courseId],
        pathIds: [],
        userIds: [person.id],
        groupIds: [],
        dueAt: null,
      })
      .expect(201);

    const notifications = await fixture.owner.notification.findMany({
      where: { userId: person.id },
      select: { type: true, title: true, href: true },
    });
    expect(notifications).toEqual([
      {
        type: "COURSE_ASSIGNED",
        title: "You've been enrolled on Fixture Course",
        href: `/courses/${fixture.courseSlug}`,
      },
    ]);

    await sendQueued();
    expect(mail.to(person.email).map((email) => email.subject)).toEqual([
      "New course: Fixture Course",
    ]);
  });

  it("still notifies in-app when the email is switched off, and says why it did not send", async () => {
    const person = await newLearner({ notifyCourseAssigned: false });

    await api()
      .post("/api/v1/enrollments")
      .set("Cookie", admin)
      .send({
        courseIds: [fixture.courseId],
        pathIds: [],
        userIds: [person.id],
        groupIds: [],
        dueAt: null,
      })
      .expect(201);

    await expect(
      fixture.owner.notification.count({ where: { userId: person.id } }),
    ).resolves.toBe(1);

    await sendQueued();
    expect(mail.to(person.email)).toEqual([]);

    const delivery = await fixture.owner.emailDelivery.findFirstOrThrow({
      where: { userId: person.id },
      select: { status: true, lastError: true },
    });
    expect(delivery.status).toBe("SKIPPED");
    expect(delivery.lastError).toMatch(/switched off/);
  });
});

describe("the daily reminders", () => {
  const run = (now: Date) =>
    inTenant(() => app.get(RemindersService).dailyForTenant(now));

  it("marks a lapsed enrolment overdue, though nobody touched it", async () => {
    const person = await newLearner();
    const enrollment = await enrol(person.id, {
      status: "IN_PROGRESS",
      dueAt: new Date(Date.now() - 2 * DAY_MS),
    });

    await run(new Date());

    const after = await fixture.owner.enrollment.findUniqueOrThrow({
      where: { id: enrollment.id },
      select: { status: true },
    });
    expect(after.status).toBe("OVERDUE");
  });

  it("chases an overdue course once a week, not once a day", async () => {
    const person = await newLearner();
    // Due before the Monday the runs pretend it is, not before today: once the
    // real date passed that Monday, a due date two days before today was still
    // to come on it, so nothing was overdue and nothing was chased.
    const monday = new Date("2026-11-02T08:00:00Z");
    await enrol(person.id, { dueAt: new Date(monday.getTime() - 2 * DAY_MS) });

    await run(monday);
    await run(new Date(monday.getTime() + DAY_MS));
    await run(new Date(monday.getTime() + 2 * DAY_MS));
    await sendQueued();

    expect(mail.to(person.email).map((email) => email.subject)).toEqual([
      "Overdue: Fixture Course",
    ]);
    await expect(
      fixture.owner.notification.count({ where: { userId: person.id, type: "OVERDUE" } }),
    ).resolves.toBe(1);

    // The week after, it is worth saying again.
    await run(new Date(monday.getTime() + 7 * DAY_MS));
    await sendQueued();
    expect(mail.to(person.email)).toHaveLength(2);
  });

  it("warns before a due date, once per due date", async () => {
    const person = await newLearner();
    await enrol(person.id, {
      status: "NOT_STARTED",
      dueAt: new Date(Date.now() + 2 * DAY_MS),
    });

    await run(new Date());
    await run(new Date());
    await sendQueued();

    const subjects = mail.to(person.email).map((email) => email.subject);
    expect(subjects).toHaveLength(1);
    expect(subjects[0]).toMatch(/^Due .*: Fixture Course$/);
  });

  it("does not send a reminder about a course finished since it was queued", async () => {
    const person = await newLearner();
    const enrollment = await enrol(person.id, {
      status: "NOT_STARTED",
      dueAt: new Date(Date.now() + DAY_MS),
    });

    await run(new Date());
    await fixture.owner.enrollment.update({
      where: { id: enrollment.id },
      data: { status: "COMPLETED", completedAt: new Date() },
    });
    await sendQueued();

    expect(mail.to(person.email)).toEqual([]);
    const delivery = await fixture.owner.emailDelivery.findFirstOrThrow({
      where: { userId: person.id, kind: "DUE_SOON" },
      select: { status: true, lastError: true },
    });
    expect(delivery).toEqual({
      status: "SKIPPED",
      lastError: "The course was finished first.",
    });
  });

  /** One for the fixture course, inside the fixture tenant's 30-day window. */
  async function certificateFor(
    userId: string,
    { issued, expires }: { issued: number; expires: number },
  ): Promise<void> {
    const template = await fixture.owner.certificateTemplate.create({
      data: {
        tenantId: fixture.tenantId,
        name: "Fixture template",
        backgroundUrl: null,
        fields: {},
        expiresAfterDays: 365,
      },
      select: { id: true },
    });
    await fixture.owner.certificate.create({
      data: {
        tenantId: fixture.tenantId,
        userId,
        courseId: fixture.courseId,
        pathId: null,
        templateId: template.id,
        title: "Fixture Course",
        learnerName: "Nia Okafor",
        verificationCode: `NW-${randomUUID()}`,
        issuedAt: new Date(Date.now() + issued * DAY_MS),
        expiresAt: new Date(Date.now() + expires * DAY_MS),
      },
    });
  }

  it("reminds somebody before their certificate lapses", async () => {
    const person = await newLearner();
    await certificateFor(person.id, { issued: -350, expires: 10 });

    await run(new Date());
    await sendQueued();

    const [email] = mail.to(person.email);
    expect(email?.subject).toMatch(/^Expires .*: Fixture Course$/);
  });

  it("does not remind somebody who has already renewed it", async () => {
    const person = await newLearner();
    await certificateFor(person.id, { issued: -350, expires: 10 });
    await certificateFor(person.id, { issued: -1, expires: 364 });

    await run(new Date());
    await sendQueued();

    expect(mail.to(person.email)).toEqual([]);
    await expect(
      fixture.owner.notification.count({ where: { userId: person.id } }),
    ).resolves.toBe(0);
  });

  it("does not send a reminder about one renewed since it was queued", async () => {
    const person = await newLearner();
    await certificateFor(person.id, { issued: -350, expires: 10 });

    await run(new Date());
    await certificateFor(person.id, { issued: 0, expires: 365 });
    await sendQueued();

    expect(mail.to(person.email)).toEqual([]);
    const delivery = await fixture.owner.emailDelivery.findFirstOrThrow({
      where: { userId: person.id, kind: "CERTIFICATE_EXPIRING" },
      select: { status: true, lastError: true },
    });
    expect(delivery).toEqual({
      status: "SKIPPED",
      lastError: "The certificate has been renewed.",
    });
  });

  it("leaves a deactivated person alone", async () => {
    const person = await newLearner({ status: "DEACTIVATED" });
    await enrol(person.id, { dueAt: new Date(Date.now() - DAY_MS) });

    await run(new Date());
    await sendQueued();

    expect(mail.to(person.email)).toEqual([]);
    await expect(
      fixture.owner.notification.count({ where: { userId: person.id } }),
    ).resolves.toBe(0);
  });
});

describe("the weekly summary", () => {
  const run = (now: Date) =>
    inTenant(() => app.get(RemindersService).weeklyForTenant(now));

  it("goes to somebody with something in progress", async () => {
    const person = await newLearner();
    await enrol(person.id, { status: "IN_PROGRESS", dueAt: null });

    await run(new Date());
    await sendQueued();

    const [email] = mail.to(person.email);
    expect(email?.subject).toBe("Your week in learning");
    expect(email?.text).toContain("In progress: Fixture Course (40%).");
  });

  it("is skipped for somebody with nothing to report", async () => {
    const person = await newLearner();

    await run(new Date());
    await sendQueued();

    expect(mail.to(person.email)).toEqual([]);
    const delivery = await fixture.owner.emailDelivery.findFirstOrThrow({
      where: { userId: person.id, kind: "WEEKLY_SUMMARY" },
      select: { status: true },
    });
    expect(delivery.status).toBe("SKIPPED");
  });
});
