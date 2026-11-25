import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { OrganisationSettingsSchema, TenantSchema } from "@corelearn/contracts";
import { hashPassword } from "@corelearn/database";

import { MAIL_TRANSPORT, type MemoryTransport } from "../mail/transport.js";
import { DeliveryService } from "../notify/delivery.service.js";
import { RemindersService } from "../notify/reminders.service.js";
import { RequestContext } from "../tenancy/request-context.js";
import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";

/**
 * Organisation settings: what an administrator sets for everybody, and what
 * only the owner may do. See docs/DECISIONS.md 196.
 */

let app: INestApplication;
let fixture: LearningFixture;
let mail: MemoryTransport;
let owner: string; // Eve, the fixture's administrator and owner
let otherAdmin: string;
let otherAdminId: string;
let learner: string;

const api = (host?: string) => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  const at = host ?? fixture.host;
  return {
    get: (url: string) => agent.get(url).set("X-Forwarded-For", ip).set("Host", at),
    post: (url: string) => agent.post(url).set("X-Forwarded-For", ip).set("Host", at),
    patch: (url: string) => agent.patch(url).set("X-Forwarded-For", ip).set("Host", at),
    delete: (url: string) => agent.delete(url).set("X-Forwarded-For", ip).set("Host", at),
  };
};

async function signIn(email: string, host?: string): Promise<string> {
  const response = await api(host)
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

const inTenant = <T>(work: () => Promise<T>) =>
  app.get(RequestContext).run(
    {
      tenant: { id: fixture.tenantId, slug: "fixture-academy", name: "Fixture Academy" },
      session: null,
    },
    work,
  );

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  mail = app.get(MAIL_TRANSPORT);

  const second = await fixture.owner.user.create({
    data: {
      tenantId: fixture.tenantId,
      email: "fay@fixture.example",
      firstName: "Fay",
      lastName: "Admin",
      avatarUrl: null,
      passwordHash: await hashPassword(DEMO_PASSWORD),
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
      notifyWeeklySummary: true,
      lastActiveAt: null,
    },
    select: { id: true },
  });
  otherAdminId = second.id;

  owner = await signIn(fixture.adminEmail);
  otherAdmin = await signIn("fay@fixture.example");
  learner = await signIn(fixture.learnerEmail);
});

afterAll(async () => {
  await fixture.cleanUp();
  await app.close();
});

beforeEach(() => {
  mail.clear();
});

describe("general settings", () => {
  it("keep a help contact and a time zone, which anybody at the address can read", async () => {
    await api()
      .patch("/api/v1/settings")
      .set("Cookie", owner)
      .send({ supportEmail: "Help@Fixture.Example", timeZone: "America/Chicago" })
      .expect(200);

    const tenant = TenantSchema.parse(
      (await api().get("/api/v1/settings").expect(200)).body,
    );
    expect(tenant.supportEmail).toBe("help@fixture.example");
    expect(tenant.timeZone).toBe("America/Chicago");
  });

  it("refuse a time zone that is not one", async () => {
    await api()
      .patch("/api/v1/settings")
      .set("Cookie", owner)
      .send({ timeZone: "Mars/Olympus_Mons" })
      .expect(422);
  });

  it("keep reminder timing with the learning settings", async () => {
    const current = TenantSchema.parse(
      (await api().get("/api/v1/settings").expect(200)).body,
    );
    const response = await api()
      .patch("/api/v1/settings")
      .set("Cookie", owner)
      .send({
        settings: { ...current.settings, dueSoonDays: 7, weeklySummaryEnabled: false },
      })
      .expect(200);
    expect(response.body.settings).toMatchObject({
      dueSoonDays: 7,
      weeklySummaryEnabled: false,
    });

    await api()
      .patch("/api/v1/settings")
      .set("Cookie", owner)
      .send({ settings: { ...current.settings, dueSoonDays: 0 } })
      .expect(422);
  });
});

describe("administrators' settings", () => {
  it("are for administrators, and say who owns the organisation", async () => {
    const settings = OrganisationSettingsSchema.parse(
      (await api().get("/api/v1/settings/organisation").set("Cookie", owner).expect(200))
        .body,
    );
    expect(settings.owner?.email).toBe(fixture.adminEmail);
    expect(settings.viewerIsOwner).toBe(true);

    const theirs = await api()
      .get("/api/v1/settings/organisation")
      .set("Cookie", otherAdmin)
      .expect(200);
    expect(theirs.body.viewerIsOwner).toBe(false);

    await api().get("/api/v1/settings/organisation").set("Cookie", learner).expect(403);
  });

  it("normalise the allowed domains, and refuse ones that are not", async () => {
    const response = await api()
      .patch("/api/v1/settings/organisation")
      .set("Cookie", owner)
      .send({ allowedEmailDomains: [" @Fixture.Example ", "fixture.example"] })
      .expect(200);
    expect(response.body.allowedEmailDomains).toEqual(["fixture.example"]);

    await api()
      .patch("/api/v1/settings/organisation")
      .set("Cookie", owner)
      .send({ allowedEmailDomains: ["not a domain"] })
      .expect(422);
  });

  it("only invite people at the allowed domains, and say which were not", async () => {
    await api()
      .patch("/api/v1/settings/organisation")
      .set("Cookie", owner)
      .send({ allowedEmailDomains: ["fixture.example"] })
      .expect(200);

    const refused = await api()
      .post("/api/v1/users/invite")
      .set("Cookie", owner)
      .send({
        emails: ["new@fixture.example", "someone@gmail.test"],
        role: "LEARNER",
        groupIds: [],
      })
      .expect(422);
    expect(refused.body.message).toContain("someone@gmail.test");

    await api()
      .post("/api/v1/users/invite")
      .set("Cookie", owner)
      .send({ emails: ["new@fixture.example"], role: "LEARNER", groupIds: [] })
      .expect(200);

    await api()
      .patch("/api/v1/settings/organisation")
      .set("Cookie", owner)
      .send({ allowedEmailDomains: [] })
      .expect(200);
  });

  it("send email with replies to the chosen address", async () => {
    await api()
      .patch("/api/v1/settings/organisation")
      .set("Cookie", owner)
      .send({ replyToEmail: "training@fixture.example" })
      .expect(200);

    await api()
      .post("/api/v1/users/invite")
      .set("Cookie", owner)
      .send({ emails: ["replies@fixture.example"], role: "LEARNER", groupIds: [] })
      .expect(200);
    await inTenant(() => app.get(DeliveryService).deliverQueued());

    const [sent] = mail.to("replies@fixture.example");
    expect(sent?.replyTo).toBe("training@fixture.example");
  });

  it("start new courses with the default certificate", async () => {
    const template = await fixture.owner.certificateTemplate.create({
      data: {
        tenantId: fixture.tenantId,
        name: "House style",
        backgroundUrl: null,
        fields: [],
        expiresAfterDays: null,
      },
      select: { id: true },
    });
    await api()
      .patch("/api/v1/settings/organisation")
      .set("Cookie", owner)
      .send({ defaultCertificateTemplateId: template.id })
      .expect(200);

    const course = await api()
      .post("/api/v1/courses")
      .set("Cookie", owner)
      .send({ title: "Defaults check", category: "General", templateId: null })
      .expect(201);
    expect(course.body.certificateTemplateId).toBe(template.id);

    // Not another organisation's.
    const theirs = await fixture.owner.certificateTemplate.findFirstOrThrow({
      where: { tenantId: { not: fixture.tenantId } },
      select: { id: true },
    });
    await api()
      .patch("/api/v1/settings/organisation")
      .set("Cookie", owner)
      .send({ defaultCertificateTemplateId: theirs.id })
      .expect(422);
  });

  it("can turn the weekly summary off for everybody", async () => {
    const current = TenantSchema.parse(
      (await api().get("/api/v1/settings").expect(200)).body,
    );
    await api()
      .patch("/api/v1/settings")
      .set("Cookie", owner)
      .send({ settings: { ...current.settings, weeklySummaryEnabled: false } })
      .expect(200);

    const before = await fixture.owner.emailDelivery.count({
      where: { tenantId: fixture.tenantId, kind: "WEEKLY_SUMMARY" },
    });
    await inTenant(() => app.get(RemindersService).weeklyForTenant(new Date()));
    const after = await fixture.owner.emailDelivery.count({
      where: { tenantId: fixture.tenantId, kind: "WEEKLY_SUMMARY" },
    });
    expect(after).toBe(before);
  });
});

describe("the owner", () => {
  it("cannot be deactivated, and is the only one who can deactivate an administrator", async () => {
    const eve = await fixture.owner.user.findFirstOrThrow({
      where: { email: fixture.adminEmail },
      select: { id: true },
    });

    const refused = await api()
      .post(`/api/v1/users/${eve.id}/deactivate`)
      .set("Cookie", otherAdmin)
      .expect(422);
    expect(refused.body.message).toContain("owner");

    const helper = await fixture.owner.user.create({
      data: {
        tenantId: fixture.tenantId,
        email: "gus@fixture.example",
        firstName: "Gus",
        lastName: "Admin",
        avatarUrl: null,
        passwordHash: null,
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
        notifyWeeklySummary: true,
        lastActiveAt: null,
      },
      select: { id: true },
    });

    await api()
      .post(`/api/v1/users/${helper.id}/deactivate`)
      .set("Cookie", otherAdmin)
      .expect(422);
    await api()
      .post(`/api/v1/users/${helper.id}/deactivate`)
      .set("Cookie", owner)
      .expect(200);
  });

  it("hands the organisation over, and only the owner can", async () => {
    await api()
      .post("/api/v1/settings/organisation/owner")
      .set("Cookie", otherAdmin)
      .send({ userId: otherAdminId })
      .expect(403);

    const learnerRow = await fixture.owner.user.findFirstOrThrow({
      where: { email: fixture.learnerEmail },
      select: { id: true },
    });
    await api()
      .post("/api/v1/settings/organisation/owner")
      .set("Cookie", owner)
      .send({ userId: learnerRow.id })
      .expect(422);

    const handed = await api()
      .post("/api/v1/settings/organisation/owner")
      .set("Cookie", owner)
      .send({ userId: otherAdminId })
      .expect(200);
    expect(handed.body).toMatchObject({
      viewerIsOwner: false,
      owner: { email: "fay@fixture.example" },
    });

    // And back, by the new owner.
    const eve = await fixture.owner.user.findFirstOrThrow({
      where: { email: fixture.adminEmail },
      select: { id: true },
    });
    await api()
      .post("/api/v1/settings/organisation/owner")
      .set("Cookie", otherAdmin)
      .send({ userId: eve.id })
      .expect(200);
  });

  it("can export everything, as a file", async () => {
    await api()
      .get("/api/v1/settings/organisation/export")
      .set("Cookie", otherAdmin)
      .expect(403);

    const response = await api()
      .get("/api/v1/settings/organisation/export")
      .set("Cookie", owner)
      .expect(200);
    expect(response.headers["content-disposition"]).toMatch(
      /^attachment; filename="fixture-academy-export-\d{4}-\d{2}-\d{2}\.json"$/,
    );
    const document = JSON.parse(response.text) as {
      organisation: { slug: string };
      people: { email: string; passwordHash?: unknown }[];
    };
    expect(document.organisation.slug).toBe("fixture-academy");
    expect(document.people.map((person) => person.email)).toContain(fixture.adminEmail);
    expect(response.text).not.toContain("argon2");
  });
});

describe("deleting an organisation", () => {
  it("takes the owner typing its address, and then removes it entirely", async () => {
    const slug = "settings-test-doomed";
    await fixture.owner.certificate.deleteMany({ where: { tenant: { slug } } });
    await fixture.owner.tenant.deleteMany({ where: { slug } });

    // Made the way an owner makes one.
    await api("localhost:4000")
      .post("/api/v1/signup")
      .send({
        firstName: "Doug",
        lastName: "Doomed",
        email: "doug@doomed.test",
        password: "a long enough password",
        confirmPassword: "a long enough password",
        organisationName: "Doomed Ltd",
        slug,
      })
      .expect(202);
    const token = /\/signup\/confirm\/([A-Za-z0-9_-]+)/.exec(
      mail.to("doug@doomed.test").at(-1)?.text ?? "",
    )?.[1];
    const host = `${slug}.localhost:3001`;
    // Confirmed on the front door, then approved by CoreLearn's staff, which
    // is what creates it (DECISIONS 230); Doug then signs in at its address.
    await api("app.localhost:3001")
      .post("/api/v1/signup/confirm")
      .send({ token })
      .expect(200);

    const staffEmail = "settings-test-staff@example.test";
    await fixture.owner.staff.deleteMany({ where: { email: staffEmail } });
    await fixture.owner.staff.create({
      data: {
        email: staffEmail,
        firstName: "Settings",
        lastName: "Test",
        passwordHash: await hashPassword("a long enough password"),
        role: "MANAGER",
        status: "ACTIVE",
      },
    });
    const staff = await api("console.localhost:3001")
      .post("/api/v1/console/auth/sign-in")
      .send({ email: staffEmail, password: "a long enough password" })
      .expect(200);
    const signup = await fixture.owner.signupRequest.findFirstOrThrow({
      where: { slug, decision: null },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });
    await api("console.localhost:3001")
      .post(`/api/v1/console/signups/${signup.id}/approve`)
      .set(
        "Cookie",
        (staff.headers["set-cookie"] as unknown as string[])
          .map((cookie) => cookie.split(";")[0])
          .join("; "),
      )
      .expect(200);
    await fixture.owner.staff.deleteMany({ where: { email: staffEmail } });

    const signedIn = await api(host)
      .post("/api/v1/auth/login")
      .send({ email: "doug@doomed.test", password: "a long enough password" })
      .expect(200);
    const doug = sessionCookie(signedIn.headers["set-cookie"]);

    await api(host)
      .delete("/api/v1/settings/organisation")
      .set("Cookie", doug)
      .send({ confirmation: "something-else" })
      .expect(422);
    expect(await fixture.owner.tenant.count({ where: { slug } })).toBe(1);

    const gone = await api(host)
      .delete("/api/v1/settings/organisation")
      .set("Cookie", doug)
      .send({ confirmation: slug })
      .expect(204);
    // Cleared: the cookie is signed, so clearing it sends an empty signed
    // value that expired in 1970.
    expect(String(gone.headers["set-cookie"])).toMatch(
      /corelearn\.sid=[^;]*;.*Expires=Thu, 01 Jan 1970/,
    );
    expect(await fixture.owner.tenant.count({ where: { slug } })).toBe(0);
    expect(await fixture.owner.user.count({ where: { email: "doug@doomed.test" } })).toBe(
      0,
    );
  });
});
