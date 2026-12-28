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
 * Two organisations on one deployment.
 *
 * This is the test the whole tenancy design exists for. It builds a second
 * tenant with its own course and its own person, then tries the things that
 * would leak: replaying a session at the other organisation's address, asking
 * for a known course id from the wrong side, signing in at the wrong host.
 *
 * None of these are prevented by application code. They are prevented by a
 * row-level security policy and by the session lookup already being scoped
 * when it happens — which is why they are worth asserting from the outside,
 * over HTTP, rather than trusting that the layers below were wired up.
 */

const OTHER_SLUG = "southwind-api-fixture";
const OTHER_HOST = `${OTHER_SLUG}.corelearn.app`;
const OTHER_EMAIL = "dana@southwind.example";

let app: INestApplication;
let owner: PrismaClient;
let otherTenantId: string;
let otherCourseId: string;
let northwindCourseId: string;
let northwindCookie: string;
let southwindCookie: string;

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    get: (url: string) => agent.get(url).set("X-Forwarded-For", ip),
    post: (url: string) => agent.post(url).set("X-Forwarded-For", ip),
  };
};

beforeAll(async () => {
  app = await createTestApp();

  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");

  // The owner connection, used only to build the fixture. The application
  // under test never gets this — it runs on the unprivileged role.
  owner = createOwnerClient({ connectionString: url });

  const tenant = await owner.tenant.upsert({
    where: { slug: OTHER_SLUG },
    update: {},
    create: {
      name: "Southwind Partners",
      slug: OTHER_SLUG,
      productName: null,
      logoUrl: null,
      markUrl: null,
      brandColor: "#2f4fb8",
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
      firstName: "Dana",
      lastName: "Okonkwo",
      avatarUrl: null,
      // Given the same demo password, so this fixture can sign in on its own
      // side — which is what makes "their data is visible to them and not to
      // Northwind" a claim with both halves tested.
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
      notifyWeeklySummary: false,
      lastActiveAt: null,
    },
  });

  const course = await owner.course.upsert({
    where: { tenantId_slug: { tenantId: otherTenantId, slug: "southwind-only-course" } },
    update: {},
    create: {
      tenantId: otherTenantId,
      title: "Southwind Only Course",
      slug: "southwind-only-course",
      summary: "Belongs to the other organisation entirely.",
      description: "",
      coverImageUrl: null,
      category: "Compliance",
      status: "PUBLISHED",
      visibility: "CATALOG",
      estimatedMinutes: 30,
      unitCount: 0,
      completionRule: "ALL_UNITS",
      certificateTemplateId: null,
      dueInDays: null,
    },
    select: { id: true },
  });
  otherCourseId = course.id;

  const northwind = await owner.course.findFirstOrThrow({
    where: { tenant: { slug: "northwind" }, status: "PUBLISHED" },
    select: { id: true, slug: true },
  });
  northwindCourseId = northwind.id;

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
  southwindCookie = sessionCookie(otherSignIn.headers["set-cookie"]);
});

afterAll(async () => {
  // Cascades to the user and the course.
  await owner.tenant.deleteMany({ where: { slug: OTHER_SLUG } });
  await owner.$disconnect();
  await app?.close();
});

describe("a session belongs to the organisation it was issued for", () => {
  it("is not accepted at another organisation's address", async () => {
    // The cookie is genuine, unexpired and unrevoked. It is simply being
    // presented at the wrong front door, and the session lookup is already
    // scoped by the time it runs — so it finds nothing rather than finding
    // somebody else's session.
    await api()
      .get("/api/v1/auth/me")
      .set("Host", OTHER_HOST)
      .set("Cookie", northwindCookie)
      .expect(401);
  });

  it("still works at its own address", async () => {
    // The control. Without this, the test above would pass even if the
    // cookie had simply stopped working everywhere.
    await api().get("/api/v1/auth/me").set("Cookie", northwindCookie).expect(200);
  });
});

describe("one organisation's data at another's address", () => {
  it("does not appear in the catalogue", async () => {
    const southwind = await api()
      .get("/api/v1/courses/catalog?limit=100")
      .set("Host", OTHER_HOST)
      .set("Cookie", southwindCookie)
      .expect(200);

    const titles = southwind.body.items.map((course: { title: string }) => course.title);

    expect(titles).toContain("Southwind Only Course");
    expect(southwind.body.total).toBe(1);
  });

  it("is not reachable by a known id", async () => {
    // The strongest form: a real course id from the other tenant, asked for
    // directly. A forgotten WHERE clause would return it.
    await api()
      .get(`/api/v1/courses/id/${northwindCourseId}`)
      .set("Host", OTHER_HOST)
      .set("Cookie", southwindCookie)
      .expect(404);
  });

  it("is not reachable by a known slug", async () => {
    await api()
      .get("/api/v1/courses/southwind-only-course")
      .set("Cookie", northwindCookie)
      .expect(404);
  });

  it("is visible from its own address, proving the fixture is real", async () => {
    // Without this the two tests above could pass because the fixture never
    // existed, which is the classic way a security test lies.
    await api()
      .get(`/api/v1/courses/id/${otherCourseId}`)
      .set("Host", OTHER_HOST)
      .set("Cookie", southwindCookie)
      .expect(200);
  });
});

describe("an address that belongs to no organisation", () => {
  it("is a 404 rather than an error mentioning tenants", async () => {
    const response = await api()
      .get("/api/v1/courses/catalog")
      .set("Host", "no-such-customer.corelearn.app")
      .set("Cookie", northwindCookie)
      .expect(404);

    expect(response.body.code).toBe("NOT_FOUND");
  });

  it("refuses a sign-in rather than falling back to some other tenant", async () => {
    // The dangerous version of a fallback: an unknown subdomain quietly
    // resolving to the default tenant would let anyone reach a real
    // organisation from an address that was never theirs.
    await api()
      .post("/api/v1/auth/login")
      .set("Host", "no-such-customer.corelearn.app")
      .send({ email: PEOPLE.admin, password: DEMO_PASSWORD })
      .expect(404);
  });

  it("never resolves a reserved subdomain to a customer of that name", async () => {
    /*
     * `admin.corelearn.app` must not be an organisation called "admin". With
     * DEFAULT_TENANT_SLUG set — which is how development and a single-tenant
     * installation run — it falls back to the default tenant instead, so the
     * observable behaviour here is that of an ordinary request: refused
     * without a session, and Northwind's data with one.
     *
     * The stricter case, where no default is configured and a reserved
     * subdomain resolves to nothing at all, is covered in tenant-host.test.ts
     * because it cannot be reached through this app's configuration.
     */
    await api()
      .get("/api/v1/courses/catalog")
      .set("Host", "admin.corelearn.app")
      .expect(401);

    const response = await api()
      .get("/api/v1/courses/catalog?limit=100")
      .set("Host", "admin.corelearn.app")
      .set("Cookie", northwindCookie)
      .expect(200);

    const titles = response.body.items.map((course: { title: string }) => course.title);
    expect(titles).not.toContain("Southwind Only Course");
  });
});

describe("signing in at the wrong organisation", () => {
  it("fails even with the correct password", async () => {
    // The account exists and the password is right — but not here. This must
    // be the same 401 as any other failure, not a hint that the address is
    // known somewhere else.
    const response = await api()
      .post("/api/v1/auth/login")
      .set("Host", OTHER_HOST)
      .send({ email: PEOPLE.admin, password: DEMO_PASSWORD })
      .expect(401);

    expect(response.body.code).toBe("UNAUTHENTICATED");
  });
});

describe("the proxy asking whether a name may have a certificate", () => {
  const ask = (domain: string) =>
    api().get(`/tls/ask?domain=${encodeURIComponent(domain)}`);

  it("says yes to an organisation that exists, and to the site's own names", async () => {
    await ask("northwind.corelearn.app").expect(200);
    await ask(OTHER_HOST).expect(200);
    await ask("corelearn.app").expect(200);
    await ask("www.corelearn.app").expect(200);
    await ask("app.corelearn.app").expect(200);
  });

  it("says no to an organisation that does not exist, a reserved name, or a stranger", async () => {
    await ask("nobody-has-this-address.corelearn.app").expect(404);
    await ask("admin.corelearn.app").expect(404);
    await ask("corelearn.app.evil.example").expect(404);
    await api().get("/tls/ask").expect(404);
  });
});
