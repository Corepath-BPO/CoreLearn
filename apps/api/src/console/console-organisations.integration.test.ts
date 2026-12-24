import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import {
  AddressAvailabilitySchema,
  AuditPageSchema,
  BYTES_PER_GB,
  ConsoleOrganisationDetailSchema,
  ConsoleOrganisationPageSchema,
  ConsolePeoplePageSchema,
  ConsolePersonDetailSchema,
  FEATURE_OFF,
  LIMIT_REACHED,
  SeatsSchema,
  TenantSchema,
  type ConsoleOrganisationDetail,
} from "@corelearn/contracts";
import { hashPassword } from "@corelearn/database";

import { MAIL_TRANSPORT, type MemoryTransport } from "../mail/transport.js";
import { PrismaService } from "../prisma/prisma.service.js";
import {
  createTestApp,
  DEMO_PASSWORD,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";
import {
  CONSOLE_HOST,
  createTestStaff,
  currentCode,
  signInStaff,
} from "../test/staff-fixture.js";
import { assertCanPublish } from "../tenancy/limits.js";
import { ORGANISATION_DEFAULTS } from "../tenancy/organisation-defaults.js";
import { RequestContext } from "../tenancy/request-context.js";

/**
 * Managing an organisation from the console, against the real database: that
 * staff can change what is theirs to change and the organisation cannot, that
 * a limit refuses the next person, file or course and removes nothing, that a
 * feature switched off is refused by the API and not only hidden, that staff
 * can help a person back in without seeing anything of theirs, and that
 * deleting takes a reason, the address and a code. See docs/DECISIONS.md
 * 262–265.
 */

const PREFIX = "orgs-test-";
const SCRATCH = "orgs-test-scratch";
const MOVED = "orgs-test-moved";

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(64),
]);
const MP4 = Buffer.concat([
  Buffer.from([0, 0, 0, 0x20]),
  Buffer.from("ftypisom"),
  Buffer.alloc(64),
]);

let app: INestApplication;
let mail: MemoryTransport;
let fixture: LearningFixture;
let admin: string;
let manager: string;
let viewer: string;
let fayId: string;

const email = (name: string) => `${PREFIX}${name}@example.test`;

const call = (host: string) => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  const prepare = (test: request.Test) =>
    test.set("X-Forwarded-For", ip).set("Host", host);
  return {
    get: (url: string) => prepare(agent.get(url)),
    post: (url: string) => prepare(agent.post(url)),
    patch: (url: string) => prepare(agent.patch(url)),
    put: (url: string) => prepare(agent.put(url)),
  };
};

/** The console, and the fixture organisation's own address. */
const consoleApi = () => call(CONSOLE_HOST);
const orgApi = (host = fixture.host) => call(host);

const org = (path = "") => `/api/v1/console/organisations/${fixture.tenantId}${path}`;

async function signInAt(host: string, address: string): Promise<string> {
  const response = await orgApi(host)
    .post("/api/v1/auth/login")
    .send({ email: address, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

const detail = async (): Promise<ConsoleOrganisationDetail> =>
  ConsoleOrganisationDetailSchema.parse(
    (await consoleApi().get(org()).set("Cookie", admin).expect(200)).body,
  );

const ALL_ON = {
  certificates: true,
  branding: true,
  videoUploads: true,
  reportsExport: true,
};

/** Sets the fixture's limits and features in one go, as a manager would. */
const setLimits = (
  change: Partial<{
    seatLimit: number | null;
    storageLimitGb: number | null;
    publishedCourseLimit: number | null;
    features: typeof ALL_ON;
    reason: string;
  }>,
) =>
  consoleApi()
    .put(org("/limits"))
    .set("Cookie", manager)
    .send({
      seatLimit: null,
      storageLimitGb: null,
      publishedCourseLimit: null,
      features: ALL_ON,
      reason: "Testing what a limit does",
      ...change,
    });

const userId = async (address: string) =>
  (
    await fixture.owner.user.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, email: address },
      select: { id: true },
    })
  ).id;

async function cleanUp(): Promise<void> {
  const owner = fixture.owner;
  await owner.certificate.deleteMany({
    where: { tenant: { slug: { in: [SCRATCH, MOVED] } } },
  });
  await owner.tenant.deleteMany({ where: { slug: { in: [SCRATCH, MOVED] } } });
  await owner.staffAuditEvent.deleteMany({
    where: { staffEmail: { startsWith: PREFIX } },
  });
  await owner.staff.deleteMany({ where: { email: { startsWith: PREFIX } } });
}

beforeAll(async () => {
  app = await createTestApp();
  mail = app.get(MAIL_TRANSPORT);
  fixture = await buildLearningFixture();
  await cleanUp();

  await createTestStaff(app, fixture.owner, {
    email: email("admin"),
    role: "SUPER_ADMIN",
  });
  await createTestStaff(app, fixture.owner, { email: email("manager"), role: "MANAGER" });
  await createTestStaff(app, fixture.owner, { email: email("viewer"), role: "VIEWER" });
  admin = await signInStaff(app, fixture.owner, email("admin"));
  manager = await signInStaff(app, fixture.owner, email("manager"));
  viewer = await signInStaff(app, fixture.owner, email("viewer"));

  // A second administrator, for ownership to go to.
  const fay = await fixture.owner.user.create({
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
  fayId = fay.id;
});

afterAll(async () => {
  await cleanUp();
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(() => {
  mail.clear();
});

describe("an organisation's details, tags and notes", () => {
  it("are changed by a manager and written down", async () => {
    const renamed = ConsoleOrganisationDetailSchema.parse(
      (
        await consoleApi()
          .patch(org())
          .set("Cookie", manager)
          .send({ name: "Fixture Academy Ltd", contactEmail: "Accounts@Fixture.Example" })
          .expect(200)
      ).body,
    );
    expect(renamed.name).toBe("Fixture Academy Ltd");
    expect(renamed.contactEmail).toBe("accounts@fixture.example");
    expect(renamed.history[0]?.action).toBe("organisation.update");
    expect(renamed.history[0]?.summary).toContain("Fixture Academy Ltd");

    const tagged = ConsoleOrganisationDetailSchema.parse(
      (
        await consoleApi()
          .put(org("/tags"))
          .set("Cookie", manager)
          .send({ tags: ["Pilot customer", "pilot CUSTOMER", "Logistics"] })
          .expect(200)
      ).body,
    );
    expect(tagged.tags).toEqual(["Pilot customer", "Logistics"]);

    const noted = ConsoleOrganisationDetailSchema.parse(
      (
        await consoleApi()
          .post(org("/notes"))
          .set("Cookie", manager)
          .send({ body: "Spoke to Eve about the Leeds depot." })
          .expect(200)
      ).body,
    );
    expect(noted.notes).toHaveLength(1);
    expect(noted.notes[0]).toMatchObject({
      body: "Spoke to Eve about the Leeds depot.",
      staffEmail: email("manager"),
    });

    // The organisation's own people see the new name, and none of the rest.
    const tenant = (await orgApi().get("/api/v1/settings").expect(200)).body as Record<
      string,
      unknown
    >;
    expect(tenant.name).toBe("Fixture Academy Ltd");
    expect(JSON.stringify(tenant)).not.toContain("Leeds");
    expect(JSON.stringify(tenant)).not.toContain("Pilot customer");
  });

  it("are found by tag in the list, which names the tags in use", async () => {
    const tags = (
      await consoleApi().get("/api/v1/console/organisations/tags").set("Cookie", viewer)
    ).body as string[];
    expect(tags).toEqual(expect.arrayContaining(["Logistics", "Pilot customer"]));

    const page = ConsoleOrganisationPageSchema.parse(
      (
        await consoleApi()
          .get("/api/v1/console/organisations?tag=Logistics")
          .set("Cookie", viewer)
          .expect(200)
      ).body,
    );
    expect(page.items.map((item) => item.id)).toContain(fixture.tenantId);
    expect(page.items.every((item) => item.tags.includes("Logistics"))).toBe(true);
  });

  it("are not a viewer's to change, and deleting is nobody's but a super admin's", async () => {
    await consoleApi()
      .patch(org())
      .set("Cookie", viewer)
      .send({ name: "Viewer's Academy", contactEmail: null })
      .expect(403);
    await consoleApi()
      .put(org("/tags"))
      .set("Cookie", viewer)
      .send({ tags: [] })
      .expect(403);
    await setLimits({}).set("Cookie", viewer).expect(403);
    await consoleApi()
      .post(org("/delete"))
      .set("Cookie", manager)
      .send({
        reason: "Should not work",
        confirm: "fixture-academy",
        code: currentCode(),
      })
      .expect(403);
  });

  it("show how much the organisation holds", async () => {
    const data = await detail();
    expect(data.usage.seats).toBe(6);
    expect(data.roles).toEqual({ administrators: 2, instructors: 2, learners: 2 });
    expect(data.usage.publishedCourses).toBeGreaterThanOrEqual(1);
    expect(data.limits).toEqual({
      seatLimit: null,
      storageLimitGb: null,
      publishedCourseLimit: null,
    });
    expect(data.features).toEqual(ALL_ON);
  });
});

describe("the limit on people", () => {
  it("refuses a list that will not fit, whole, and takes one that will", async () => {
    await setLimits({ seatLimit: 7 }).expect(200);
    const eve = await signInAt(fixture.host, fixture.adminEmail);

    const seats = SeatsSchema.parse(
      (await orgApi().get("/api/v1/users/seats").set("Cookie", eve).expect(200)).body,
    );
    expect(seats).toEqual({ limit: 7, used: 6 });

    const refused = await orgApi()
      .post("/api/v1/users/invite")
      .set("Cookie", eve)
      .send({
        emails: ["one@fixture.example", "two@fixture.example"],
        role: "LEARNER",
        groupIds: [],
      })
      .expect(409);
    expect(refused.body).toMatchObject({ code: LIMIT_REACHED });
    expect((refused.body as { message: string }).message).toContain("Nobody was invited");
    expect((refused.body as { message: string }).message).toContain("room for 7 people");
    expect(
      await fixture.owner.user.count({ where: { email: "one@fixture.example" } }),
    ).toBe(0);

    await orgApi()
      .post("/api/v1/users/invite")
      .set("Cookie", eve)
      .send({ emails: ["one@fixture.example"], role: "LEARNER", groupIds: [] })
      .expect(200);

    // Full now: somebody deactivated cannot come back until a place is free.
    const learnerId = await userId(fixture.otherLearnerEmail);
    await orgApi()
      .post(`/api/v1/users/${learnerId}/deactivate`)
      .set("Cookie", eve)
      .expect(200);
    await orgApi()
      .post("/api/v1/users/invite")
      .set("Cookie", eve)
      .send({ emails: ["two@fixture.example"], role: "LEARNER", groupIds: [] })
      .expect(200);
    const back = await orgApi()
      .post(`/api/v1/users/${learnerId}/reactivate`)
      .set("Cookie", eve)
      .expect(409);
    expect(back.body).toMatchObject({ code: LIMIT_REACHED });

    // Raised, they fit. A limit removes nobody and refuses only the next one.
    await setLimits({ seatLimit: 8 }).expect(200);
    await orgApi()
      .post(`/api/v1/users/${learnerId}/reactivate`)
      .set("Cookie", eve)
      .expect(200);

    const data = await detail();
    expect(data.usage.seats).toBe(8);
    expect(
      data.history.some((event) => event.summary.includes("People limit 7 → 8")),
    ).toBe(true);

    await fixture.owner.user.deleteMany({
      where: { email: { in: ["one@fixture.example", "two@fixture.example"] } },
    });
    await setLimits({ seatLimit: null }).expect(200);
  });

  it("is not the organisation's own to raise", async () => {
    const prisma = app.get(PrismaService);
    const attempt = app.get(RequestContext).run(
      {
        tenant: {
          id: fixture.tenantId,
          slug: "fixture-academy",
          name: "Fixture Academy",
        },
        session: null,
      },
      () =>
        prisma.scoped.tenant.update({
          where: { id: fixture.tenantId },
          data: { seatLimit: 100_000 },
        }),
    );
    await expect(attempt).rejects.toThrow();

    const row = await fixture.owner.tenant.findUniqueOrThrow({
      where: { id: fixture.tenantId },
      select: { seatLimit: true },
    });
    expect(row.seatLimit).toBeNull();
  });

  it("needs a reason, and something to have changed", async () => {
    await setLimits({ reason: "" }).expect(422);
    await setLimits({}).expect(422);
  });
});

describe("the limits on storage and published courses", () => {
  it("refuse the next upload when storage is full, and keep what is there", async () => {
    const eve = await signInAt(fixture.host, fixture.adminEmail);
    const eveId = await userId(fixture.adminEmail);
    await fixture.owner.storedFile.create({
      data: {
        tenantId: fixture.tenantId,
        purpose: "LESSON_PDF",
        key: `${fixture.tenantId}/LESSON_PDF/orgs-test-big`,
        fileName: "big.pdf",
        contentType: "application/pdf",
        sizeBytes: BYTES_PER_GB,
        uploadedById: eveId,
      },
    });
    await setLimits({ storageLimitGb: 1 }).expect(200);
    expect((await detail()).usage.storageBytes).toBe(BYTES_PER_GB);

    const refused = await orgApi()
      .post("/api/v1/files?purpose=LOGO")
      .set("Cookie", eve)
      .attach("file", PNG, "logo.png")
      .expect(409);
    expect(refused.body).toMatchObject({ code: LIMIT_REACHED });
    expect((refused.body as { message: string }).message).toContain(
      "logo.png was not uploaded",
    );

    await setLimits({ storageLimitGb: 2 }).expect(200);
    await orgApi()
      .post("/api/v1/files?purpose=LOGO")
      .set("Cookie", eve)
      .attach("file", PNG, "logo.png")
      .expect(201);

    await fixture.owner.storedFile.deleteMany({
      where: { key: `${fixture.tenantId}/LESSON_PDF/orgs-test-big` },
    });
    await setLimits({ storageLimitGb: null }).expect(200);
  });

  it("refuse another published course, and not the one already published", async () => {
    const published = await fixture.owner.course.count({
      where: { tenantId: fixture.tenantId, status: "PUBLISHED" },
    });
    await setLimits({ publishedCourseLimit: published }).expect(200);

    const prisma = app.get(PrismaService);
    const inFixture = <T>(work: () => Promise<T>) =>
      app.get(RequestContext).run(
        {
          tenant: {
            id: fixture.tenantId,
            slug: "fixture-academy",
            name: "Fixture Academy",
          },
          session: null,
        },
        work,
      );

    await expect(
      inFixture(() =>
        prisma.transaction((tx) =>
          assertCanPublish(tx, fixture.tenantId, "a-new-course"),
        ),
      ),
    ).rejects.toMatchObject({ response: { code: LIMIT_REACHED } });
    await expect(
      inFixture(() =>
        prisma.transaction((tx) =>
          assertCanPublish(tx, fixture.tenantId, fixture.courseId),
        ),
      ),
    ).resolves.toBeUndefined();

    await setLimits({ publishedCourseLimit: null }).expect(200);
  });
});

describe("a feature switched off", () => {
  it("is refused by the API, and comes back as it was", async () => {
    const eve = await signInAt(fixture.host, fixture.adminEmail);
    await orgApi()
      .patch("/api/v1/settings")
      .set("Cookie", eve)
      .send({ brandColor: "#123456" })
      .expect(200);

    await setLimits({
      features: { ...ALL_ON, branding: false, videoUploads: false },
    }).expect(200);

    const masked = TenantSchema.parse(
      (await orgApi().get("/api/v1/settings").expect(200)).body,
    );
    expect(masked.features).toMatchObject({ branding: false, videoUploads: false });
    expect(masked.brandColor).toBe(ORGANISATION_DEFAULTS.brandColor);

    const colour = await orgApi()
      .patch("/api/v1/settings")
      .set("Cookie", eve)
      .send({ brandColor: "#654321" })
      .expect(403);
    expect(colour.body).toMatchObject({ code: FEATURE_OFF });
    // A form sending back the look it was shown changes nothing and is not refused.
    await orgApi()
      .patch("/api/v1/settings")
      .set("Cookie", eve)
      .send({ brandColor: masked.brandColor, timeZone: "UTC" })
      .expect(200);

    const video = await orgApi()
      .post("/api/v1/files?purpose=LESSON_VIDEO")
      .set("Cookie", eve)
      .attach("file", MP4, "Intro.mp4")
      .expect(403);
    expect(video.body).toMatchObject({ code: FEATURE_OFF });

    await setLimits({}).expect(200);
    const restored = TenantSchema.parse(
      (await orgApi().get("/api/v1/settings").expect(200)).body,
    );
    expect(restored.brandColor).toBe("#123456");
    expect(restored.features).toEqual(ALL_ON);
  });
});

describe("who owns and runs an organisation", () => {
  it("passes to another active administrator, with a reason, and both are told", async () => {
    await consoleApi()
      .post(org("/owner"))
      .set("Cookie", manager)
      .send({ userId: await userId(fixture.learnerEmail), reason: "Should not work" })
      .expect(422);

    const moved = ConsoleOrganisationDetailSchema.parse(
      (
        await consoleApi()
          .post(org("/owner"))
          .set("Cookie", manager)
          .send({ userId: fayId, reason: "Eve is leaving the company" })
          .expect(200)
      ).body,
    );
    expect(moved.owner?.email).toBe("fay@fixture.example");
    expect(moved.history[0]?.summary).toContain("Eve is leaving the company");
    expect(mail.to("fay@fixture.example")).toHaveLength(1);
    expect(mail.to(fixture.adminEmail)).toHaveLength(1);

    // And back, so the rest of the file finds Eve the owner.
    await consoleApi()
      .post(org("/owner"))
      .set("Cookie", manager)
      .send({ userId: await userId(fixture.adminEmail), reason: "Putting it back" })
      .expect(200);
  });

  it("gains an administrator staff invite, who can be sent the invitation again", async () => {
    const invited = ConsoleOrganisationDetailSchema.parse(
      (
        await consoleApi()
          .post(org("/administrators"))
          .set("Cookie", manager)
          .send({ email: "Rescue@Fixture.Example" })
          .expect(200)
      ).body,
    );
    const person = invited.administrators.find(
      (entry) => entry.email === "rescue@fixture.example",
    );
    expect(person).toMatchObject({ status: "INVITED", owner: false });

    await consoleApi()
      .post(org("/administrators"))
      .set("Cookie", manager)
      .send({ email: "rescue@fixture.example" })
      .expect(422);

    await consoleApi()
      .post(org(`/administrators/${person?.id ?? ""}/resend`))
      .set("Cookie", manager)
      .expect(200);
    expect(
      await fixture.owner.invite.count({
        where: { tenantId: fixture.tenantId, email: "rescue@fixture.example" },
      }),
    ).toBe(2);
    // Only the newest link still works (DECISIONS 266).
    expect(
      await fixture.owner.invite.count({
        where: {
          tenantId: fixture.tenantId,
          email: "rescue@fixture.example",
          expiresAt: { gt: new Date() },
        },
      }),
    ).toBe(1);

    await fixture.owner.user.deleteMany({ where: { email: "rescue@fixture.example" } });
  });
});

describe("people, across organisations", () => {
  it("are found by name or address, with where they belong", async () => {
    const page = ConsolePeoplePageSchema.parse(
      (
        await consoleApi()
          .get("/api/v1/console/people?search=eve%20fixture.example")
          .set("Cookie", viewer)
          .expect(200)
      ).body,
    );
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({
      email: fixture.adminEmail,
      owner: true,
      organisation: { id: fixture.tenantId },
    });
    expect(page.everybody).toBeGreaterThanOrEqual(page.total);

    const admins = ConsolePeoplePageSchema.parse(
      (
        await consoleApi()
          .get(`/api/v1/console/people?organisationId=${fixture.tenantId}&role=ADMIN`)
          .set("Cookie", viewer)
          .expect(200)
      ).body,
    );
    expect(admins.items.map((item) => item.email).sort()).toEqual([
      fixture.adminEmail,
      "fay@fixture.example",
    ]);

    const csv = await consoleApi()
      .get(`/api/v1/console/people/export?organisationId=${fixture.tenantId}`)
      .set("Cookie", viewer)
      .expect(200);
    expect(csv.text).toContain(fixture.learnerEmail);
    expect(csv.text).not.toContain("password");
  });

  it("can be signed out, sent a password link and deactivated, each with a reason", async () => {
    const id = await userId(fixture.learnerEmail);
    const cookie = await signInAt(fixture.host, fixture.learnerEmail);
    const person = (path: string) => `/api/v1/console/people/${id}${path}`;

    await consoleApi()
      .post(person("/sign-out"))
      .set("Cookie", viewer)
      .send({ reason: "No" })
      .expect(403);
    await consoleApi()
      .post(person("/sign-out"))
      .set("Cookie", manager)
      .send({})
      .expect(422);

    const before = ConsolePersonDetailSchema.parse(
      (await consoleApi().get(person("")).set("Cookie", manager).expect(200)).body,
    );
    expect(before.sessions).toBeGreaterThanOrEqual(1);

    const out = ConsolePersonDetailSchema.parse(
      (
        await consoleApi()
          .post(person("/sign-out"))
          .set("Cookie", manager)
          .send({ reason: "They lost their laptop" })
          .expect(200)
      ).body,
    );
    expect(out.sessions).toBe(0);
    expect(out.history[0]?.summary).toContain("They lost their laptop");
    await orgApi().get("/api/v1/auth/me").set("Cookie", cookie).expect(401);

    await consoleApi()
      .post(person("/password-link"))
      .set("Cookie", manager)
      .send({ reason: "Asked by phone" })
      .expect(200);
    expect(await fixture.owner.passwordResetToken.count({ where: { userId: id } })).toBe(
      1,
    );

    await consoleApi()
      .post(person("/deactivate"))
      .set("Cookie", manager)
      .send({ reason: "Left the company" })
      .expect(200);
    await orgApi()
      .post("/api/v1/auth/login")
      .send({ email: fixture.learnerEmail, password: DEMO_PASSWORD })
      .expect(401);

    const back = ConsolePersonDetailSchema.parse(
      (
        await consoleApi()
          .post(person("/reactivate"))
          .set("Cookie", manager)
          .send({ reason: "Deactivated by mistake" })
          .expect(200)
      ).body,
    );
    expect(back.status).toBe("ACTIVE");

    const log = AuditPageSchema.parse(
      (
        await consoleApi()
          .get("/api/v1/console/audit?category=people")
          .set("Cookie", admin)
          .expect(200)
      ).body,
    );
    expect(log.items.map((event) => event.action)).toEqual(
      expect.arrayContaining([
        "person.sign-out",
        "person.password-link",
        "person.deactivate",
        "person.reactivate",
      ]),
    );
  });

  it("do not include deactivating an owner", async () => {
    const refused = await consoleApi()
      .post(`/api/v1/console/people/${await userId(fixture.adminEmail)}/deactivate`)
      .set("Cookie", manager)
      .send({ reason: "Should not work" })
      .expect(422);
    expect((refused.body as { message: string }).message).toContain("Transfer ownership");
  });
});

describe("an organisation's address, and deleting it", () => {
  let scratchId: string;

  it("moves, signing everybody out and telling its administrators", async () => {
    const created = ConsoleOrganisationDetailSchema.parse(
      (
        await consoleApi()
          .post("/api/v1/console/organisations")
          .set("Cookie", manager)
          .send({
            name: "Scratch Org",
            slug: SCRATCH,
            adminEmail: "owner@scratch.example",
          })
          .expect(201)
      ).body,
    );
    scratchId = created.id;
    const scratch = (path = "") => `/api/v1/console/organisations/${scratchId}${path}`;

    // Its administrator has accepted, so there is somebody to tell and to sign out.
    await fixture.owner.user.updateMany({
      where: { tenantId: scratchId },
      data: {
        status: "ACTIVE",
        firstName: "Olu",
        lastName: "Owner",
        passwordHash: await hashPassword(DEMO_PASSWORD),
      },
    });
    const host = fixture.host.replace("fixture-academy", SCRATCH);
    const cookie = await signInAt(host, "owner@scratch.example");

    const taken = AddressAvailabilitySchema.parse(
      (
        await consoleApi()
          .get(scratch("/address-available?slug=fixture-academy"))
          .set("Cookie", manager)
          .expect(200)
      ).body,
    );
    expect(taken.available).toBe(false);
    // Twice in the query is an array, which used to reach the check as one and
    // come back a 500.
    await consoleApi()
      .get(scratch("/address-available?slug=a&slug=b"))
      .set("Cookie", manager)
      .expect(422);
    await consoleApi()
      .post(scratch("/address"))
      .set("Cookie", manager)
      .send({ slug: "fixture-academy", notify: false })
      .expect(422);

    mail.clear();
    const moved = await consoleApi()
      .post(scratch("/address"))
      .set("Cookie", manager)
      .send({ slug: MOVED, notify: true })
      .expect(200);
    expect(moved.body).toMatchObject({ slug: MOVED, emailed: 1 });
    expect(mail.to("owner@scratch.example")).toHaveLength(1);

    const newHost = fixture.host.replace("fixture-academy", MOVED);
    await orgApi(host).get("/api/v1/settings").expect(404);
    await orgApi(newHost).get("/api/v1/settings").expect(200);
    await orgApi(newHost).get("/api/v1/auth/me").set("Cookie", cookie).expect(401);
  });

  it("is deleted for good only with a reason, its address and a code", async () => {
    const remove = (body: Record<string, string>) =>
      consoleApi()
        .post(`/api/v1/console/organisations/${scratchId}/delete`)
        .set("Cookie", admin)
        .send(body);

    await fixture.owner.staff.update({
      where: { email: email("admin") },
      data: { totpLastStep: null },
    });

    await remove({
      reason: "Asked to close",
      confirm: SCRATCH,
      code: currentCode(),
    }).expect(422);
    await remove({ reason: "Asked to close", confirm: MOVED, code: "000000" }).expect(
      422,
    );
    expect(await fixture.owner.tenant.count({ where: { id: scratchId } })).toBe(1);

    await fixture.owner.staff.update({
      where: { email: email("admin") },
      data: { totpLastStep: null, totpFailedCount: 0 },
    });
    await remove({
      reason: "Asked to close their account",
      confirm: MOVED,
      code: currentCode(),
    }).expect(204);

    expect(await fixture.owner.tenant.count({ where: { id: scratchId } })).toBe(0);
    expect(await fixture.owner.user.count({ where: { tenantId: scratchId } })).toBe(0);
    await consoleApi()
      .get(`/api/v1/console/organisations/${scratchId}`)
      .set("Cookie", admin)
      .expect(404);

    // The record that it existed, and who deleted it and why, outlives it.
    const log = AuditPageSchema.parse(
      (
        await consoleApi()
          .get("/api/v1/console/audit?search=Scratch%20Org")
          .set("Cookie", admin)
          .expect(200)
      ).body,
    );
    const entry = log.items.find((event) => event.action === "organisation.delete");
    expect(entry?.summary).toContain("Asked to close their account");
    expect(entry?.staffEmail).toBe(email("admin"));
  });
});
