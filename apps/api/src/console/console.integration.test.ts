import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import {
  ConsoleAuthStepSchema,
  ConsoleOrganisationDetailSchema,
  ConsoleOrganisationPageSchema,
  ConsoleOverviewSchema,
  ConsolePricingSchema,
  ConsoleSessionSchema,
  ConsoleSignupSchema,
  SignupDecisionResultSchema,
  StaffInviteResultSchema,
  StaffMemberSchema,
  WebsitePricingSchema,
  type BuiltInStaffRole,
} from "@corelearn/contracts";
import {
  createAppClient,
  createOwnerClient,
  type PrismaClient,
} from "@corelearn/database";

import { MAIL_TRANSPORT, type MemoryTransport } from "../mail/transport.js";
import {
  createTestApp,
  DEMO_PASSWORD,
  newClientIp,
  PEOPLE,
  sessionCookie,
} from "../test/app-fixture.js";
import {
  createTestStaff,
  signInStaff,
  staffCookie,
  STAFF_PASSWORD,
} from "../test/staff-fixture.js";

/**
 * The console, end to end against the real database.
 *
 * What matters most here is in the database rather than in the code: that a
 * staff account opens the console and nothing else, that an organisation's
 * session opens nothing in the console, that the application role cannot read
 * a staff table or switch an organisation off, and that approving a sign-up
 * is what creates an organisation. See docs/DECISIONS.md 228–230.
 */

const CONSOLE = "console.localhost:3001";
const FRONT_DOOR = "app.localhost:3001";

const PREFIX = "console-test-";
const PASSWORD = STAFF_PASSWORD;

let app: INestApplication;
let mail: MemoryTransport;
let owner: PrismaClient;

const api = (host = CONSOLE) => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  const prepare = (call: request.Test) =>
    call.set("X-Forwarded-For", ip).set("Host", host);
  return {
    get: (url: string) => prepare(agent.get(url)),
    post: (url: string) => prepare(agent.post(url)),
    patch: (url: string) => prepare(agent.patch(url)),
    put: (url: string) => prepare(agent.put(url)),
  };
};

const emailOf = (role: BuiltInStaffRole) => `${PREFIX}${role.toLowerCase()}@example.test`;

/** Signs a seeded member of staff in, both steps, and returns their cookie. */
function signInAs(role: BuiltInStaffRole): Promise<string> {
  return signInStaff(app, owner, emailOf(role));
}

/** Signs somebody up, confirms their email, and returns the request's id. */
async function confirmedSignup(slug: string): Promise<string> {
  const email = `${slug}@example.test`;
  await api("localhost:4000")
    .post("/api/v1/signup")
    .send({
      firstName: "Ada",
      lastName: "Owner",
      email,
      password: PASSWORD,
      confirmPassword: PASSWORD,
      organisationName: "Console Test Ltd",
      slug,
    })
    .expect(202);
  const token = /\/signup\/confirm\/([A-Za-z0-9_-]+)/.exec(
    mail.to(email).at(-1)?.text ?? "",
  )?.[1];
  if (!token) throw new Error("No confirmation link was emailed.");
  await api(FRONT_DOOR).post("/api/v1/signup/confirm").send({ token }).expect(200);

  const row = await owner.signupRequest.findFirstOrThrow({
    where: { slug, email },
    select: { id: true },
  });
  return row.id;
}

async function cleanUp(): Promise<void> {
  const tenants = await owner.tenant.findMany({
    where: { slug: { startsWith: PREFIX } },
    select: { id: true },
  });
  const ids = tenants.map((tenant) => tenant.id);
  await owner.certificate.deleteMany({ where: { tenantId: { in: ids } } });
  await owner.tenant.deleteMany({ where: { id: { in: ids } } });
  await owner.signupRequest.deleteMany({ where: { slug: { startsWith: PREFIX } } });
  await owner.staffAuditEvent.deleteMany({
    where: { staffEmail: { startsWith: PREFIX } },
  });
  await owner.staff.deleteMany({ where: { email: { startsWith: PREFIX } } });
  await owner.staffCustomRole.deleteMany({ where: { name: { startsWith: PREFIX } } });
}

beforeAll(async () => {
  app = await createTestApp();
  mail = app.get(MAIL_TRANSPORT);
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  owner = createOwnerClient({ connectionString: url });
  await cleanUp();

  for (const role of ["SUPER_ADMIN", "MANAGER", "VIEWER"] as const) {
    await createTestStaff(app, owner, { email: emailOf(role), role });
  }
});

afterAll(async () => {
  await cleanUp();
  await owner.$disconnect();
  await app?.close();
});

beforeEach(() => {
  mail.clear();
});

describe("where the console answers", () => {
  it("does not exist at an organisation's address, the front door or the bare API", async () => {
    for (const host of ["northwind.localhost:3001", FRONT_DOOR, "localhost:4000"]) {
      await api(host).get("/api/v1/console/auth/me").expect(404);
      await api(host)
        .post("/api/v1/console/auth/sign-in")
        .send({ email: emailOf("SUPER_ADMIN"), password: PASSWORD })
        .expect(404);
    }
  });

  it("is no organisation's address, even where there is a default organisation", async () => {
    // The tests run with a default organisation; the console must not be it.
    await api().get("/api/v1/settings").expect(404);
    await api()
      .post("/api/v1/auth/login")
      .send({ email: PEOPLE.admin, password: DEMO_PASSWORD })
      .expect(404);
  });

  it("refuses every route without a staff session", async () => {
    for (const path of [
      "auth/me",
      "overview",
      "audit",
      "organisations",
      "organisations/anything",
      "signups",
      "staff",
      "pricing",
    ]) {
      await api().get(`/api/v1/console/${path}`).expect(401);
    }
    await api()
      .put("/api/v1/console/pricing")
      .send({ teamPriceCents: 1, freeUpTo: 1 })
      .expect(401);
    await api().post("/api/v1/console/organisations/x/suspend").send({}).expect(401);
    await api().post("/api/v1/console/signups/x/approve").expect(401);
    await api().post("/api/v1/console/staff").send({}).expect(401);
  });
});

describe("signing in", () => {
  it("gives a wrong password and an unknown address the same answer", async () => {
    const wrong = await api()
      .post("/api/v1/console/auth/sign-in")
      .send({ email: emailOf("SUPER_ADMIN"), password: "not the password at all" })
      .expect(401);
    const unknown = await api()
      .post("/api/v1/console/auth/sign-in")
      .send({ email: "nobody@example.test", password: PASSWORD })
      .expect(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.headers["set-cookie"]).toBeUndefined();
  });

  it("signs staff in with a cookie of its own, and says what they may do", async () => {
    const response = await api()
      .post("/api/v1/console/auth/sign-in")
      .send({ email: emailOf("MANAGER"), password: PASSWORD })
      .expect(200);

    // The password is half of it: what comes back is where they have got to.
    expect(ConsoleAuthStepSchema.parse(response.body)).toEqual({
      state: "CODE_REQUIRED",
    });

    const setCookie = String(response.headers["set-cookie"]);
    expect(setCookie).toContain("corelearn.staff=");
    expect(setCookie).toContain("HttpOnly");
    // The console host's alone: no Domain attribute to widen it.
    expect(setCookie).not.toMatch(/Domain=/i);

    const cookie = await signInAs("MANAGER");
    const me = await api()
      .get("/api/v1/console/auth/me")
      .set("Cookie", cookie)
      .expect(200);
    const session = ConsoleSessionSchema.parse(me.body);
    expect(session.staff).toMatchObject({
      email: emailOf("MANAGER"),
      role: "MANAGER",
      roleName: "Manager",
      twoFactor: true,
    });
    expect(session.permissions).toContain("signup:review");
    expect(session.permissions).not.toContain("staff:manage");
  });

  it("keeps the two kinds of session apart, in both directions", async () => {
    const staff = await signInAs("SUPER_ADMIN");
    // A staff cookie is nobody at an organisation's address.
    await api("northwind.localhost:3001")
      .get("/api/v1/users")
      .set("Cookie", staff)
      .expect(401);

    const login = await api("northwind.localhost:3001")
      .post("/api/v1/auth/login")
      .send({ email: PEOPLE.admin, password: DEMO_PASSWORD })
      .expect(200);
    const admin = sessionCookie(login.headers["set-cookie"]);
    // An organisation's administrator is nobody in the console.
    await api().get("/api/v1/console/organisations").set("Cookie", admin).expect(401);
  });

  it("signs out by ending the session, not by forgetting the cookie", async () => {
    const cookie = await signInAs("VIEWER");
    await api().post("/api/v1/console/auth/sign-out").set("Cookie", cookie).expect(204);
    await api().get("/api/v1/console/auth/me").set("Cookie", cookie).expect(401);
  });
});

describe("what each role may do", () => {
  it("lets a viewer look and change nothing", async () => {
    const cookie = await signInAs("VIEWER");
    await api().get("/api/v1/console/organisations").set("Cookie", cookie).expect(200);
    await api().get("/api/v1/console/signups").set("Cookie", cookie).expect(200);
    await api().get("/api/v1/console/overview").set("Cookie", cookie).expect(200);

    await api().get("/api/v1/console/staff").set("Cookie", cookie).expect(403);
    await api().get("/api/v1/console/audit").set("Cookie", cookie).expect(403);
    await api()
      .post("/api/v1/console/organisations")
      .set("Cookie", cookie)
      .send({ name: "Nope", slug: `${PREFIX}nope`, adminEmail: "a@example.test" })
      .expect(403);
    await api()
      .post("/api/v1/console/organisations/x/suspend")
      .set("Cookie", cookie)
      .send({ reason: "because" })
      .expect(403);
    await api()
      .post("/api/v1/console/signups/x/approve")
      .set("Cookie", cookie)
      .expect(403);
  });

  it("keeps staff management to super admins", async () => {
    const manager = await signInAs("MANAGER");
    await api().get("/api/v1/console/staff").set("Cookie", manager).expect(403);
    await api()
      .post("/api/v1/console/staff")
      .set("Cookie", manager)
      .send({
        email: `${PREFIX}sneaky@example.test`,
        firstName: "S",
        lastName: "N",
        role: "SUPER_ADMIN",
      })
      .expect(403);
  });
});

describe("organisations", () => {
  it("lists every organisation with its counts, and finds one by name", async () => {
    const cookie = await signInAs("VIEWER");
    const all = await api()
      .get("/api/v1/console/organisations")
      .set("Cookie", cookie)
      .expect(200);
    const rows = ConsoleOrganisationPageSchema.parse(all.body).items;
    const northwind = rows.find((row) => row.slug === "northwind");
    expect(northwind).toMatchObject({
      status: "ACTIVE",
      url: "http://northwind.localhost:3001",
    });
    expect(northwind?.activeUsers).toBeGreaterThan(0);
    expect(northwind?.courses).toBeGreaterThan(0);

    const found = await api()
      .get("/api/v1/console/organisations?search=NORTHW")
      .set("Cookie", cookie)
      .expect(200);
    expect(
      ConsoleOrganisationPageSchema.parse(found.body).items.map((row) => row.slug),
    ).toEqual(["northwind"]);

    const overview = await api()
      .get("/api/v1/console/overview")
      .set("Cookie", cookie)
      .expect(200);
    expect(
      ConsoleOverviewSchema.parse(overview.body).organisations.total,
    ).toBeGreaterThan(0);
  });

  it("creates one, invites its administrator, suspends it and brings it back", async () => {
    const slug = `${PREFIX}made`;
    const cookie = await signInAs("MANAGER");

    const created = await api()
      .post("/api/v1/console/organisations")
      .set("Cookie", cookie)
      .send({ name: "Console Made Ltd", slug, adminEmail: "First.Admin@example.test" })
      .expect(201);
    const organisation = ConsoleOrganisationDetailSchema.parse(created.body);
    expect(organisation).toMatchObject({ slug, status: "ACTIVE" });
    expect(organisation.administrators).toEqual([
      expect.objectContaining({
        email: "first.admin@example.test",
        status: "INVITED",
        owner: true,
      }),
    ]);
    // The invitation is in the organisation's own outbox, like any other.
    expect(
      await owner.emailDelivery.count({
        where: { tenantId: organisation.id, kind: "INVITATION" },
      }),
    ).toBe(1);

    // The address works…
    await api(`${slug}.localhost:3001`).get("/api/v1/settings").expect(200);

    // …a reason is required to suspend it…
    await api()
      .post(`/api/v1/console/organisations/${organisation.id}/suspend`)
      .set("Cookie", cookie)
      .send({ reason: "" })
      .expect(422);

    const suspended = await api()
      .post(`/api/v1/console/organisations/${organisation.id}/suspend`)
      .set("Cookie", cookie)
      .send({ reason: "Payment overdue" })
      .expect(200);
    expect(ConsoleOrganisationDetailSchema.parse(suspended.body)).toMatchObject({
      status: "SUSPENDED",
      suspendedReason: "Payment overdue",
    });

    // …and then nothing there answers, public routes included.
    const refused = await api(`${slug}.localhost:3001`)
      .get("/api/v1/settings")
      .expect(403);
    expect(refused.body.code).toBe("ORGANISATION_SUSPENDED");
    // The reason is staff's, and is not what the organisation is told.
    expect(JSON.stringify(refused.body)).not.toContain("Payment overdue");

    await api()
      .post(`/api/v1/console/organisations/${organisation.id}/suspend`)
      .set("Cookie", cookie)
      .send({ reason: "Again" })
      .expect(409);

    const back = await api()
      .post(`/api/v1/console/organisations/${organisation.id}/reactivate`)
      .set("Cookie", cookie)
      .expect(200);
    const detail = ConsoleOrganisationDetailSchema.parse(back.body);
    expect(detail.status).toBe("ACTIVE");
    expect(detail.history.map((event) => event.action)).toEqual([
      "organisation.reactivate",
      "organisation.suspend",
      "organisation.create",
    ]);
    await api(`${slug}.localhost:3001`).get("/api/v1/settings").expect(200);
  });

  it("refuses an address that is taken or reserved", async () => {
    const cookie = await signInAs("MANAGER");
    for (const slug of ["northwind", "console"]) {
      const response = await api()
        .post("/api/v1/console/organisations")
        .set("Cookie", cookie)
        .send({ name: "Taken Ltd", slug, adminEmail: "a@example.test" })
        .expect(422);
      expect(response.body.fieldErrors.slug).toHaveLength(1);
    }
  });
});

describe("sign-up requests", () => {
  it("tells the staff who can review that one is waiting, and nobody else", async () => {
    await confirmedSignup(`${PREFIX}announced`);
    expect(mail.to(emailOf("MANAGER")).at(-1)?.subject).toBe(
      "Sign-up waiting for review: Console Test Ltd",
    );
    expect(mail.to(emailOf("SUPER_ADMIN"))).toHaveLength(1);
    expect(mail.to(emailOf("VIEWER"))).toHaveLength(0);
  });

  it("creates the organisation when a request is approved, and only then", async () => {
    const slug = `${PREFIX}approved`;
    const id = await confirmedSignup(slug);
    const cookie = await signInAs("MANAGER");

    const waiting = await api()
      .get("/api/v1/console/signups?state=PENDING")
      .set("Cookie", cookie)
      .expect(200);
    expect(
      ConsoleSignupSchema.array()
        .parse(waiting.body)
        .find((row) => row.id === id),
    ).toMatchObject({
      slug,
      state: "PENDING",
      slugAvailable: true,
      organisationId: null,
    });
    expect(await owner.tenant.count({ where: { slug } })).toBe(0);

    mail.clear();
    const answer = await api()
      .post(`/api/v1/console/signups/${id}/approve`)
      .set("Cookie", cookie)
      .expect(200);
    const result = SignupDecisionResultSchema.parse(answer.body);
    expect(result.emailed).toBe(true);
    expect(result.signup).toMatchObject({
      state: "APPROVED",
      decidedBy: "Test MANAGER",
      slugAvailable: false,
    });
    expect(result.signup.organisationId).not.toBeNull();

    // They are told, with a link to their own address.
    const email = mail.to(`${slug}@example.test`).at(-1);
    expect(email?.subject).toBe("Console Test Ltd is ready on CoreLearn");
    expect(email?.text).toContain(`http://${slug}.localhost:3001/login`);

    // The password they chose on the form signs them in, as its owner.
    const login = await api(`${slug}.localhost:3001`)
      .post("/api/v1/auth/login")
      .send({ email: `${slug}@example.test`, password: PASSWORD })
      .expect(200);
    expect(login.body.user).toMatchObject({ firstName: "Ada", role: "ADMIN" });
    const tenant = await owner.tenant.findUniqueOrThrow({
      where: { slug },
      select: { ownerId: true, defaultCertificateTemplateId: true },
    });
    expect(tenant.ownerId).toBe(login.body.user.id);
    expect(tenant.defaultCertificateTemplateId).not.toBeNull();

    // The hash has left the request, and it cannot be decided twice.
    const row = await owner.signupRequest.findUniqueOrThrow({
      where: { id },
      select: { passwordHash: true },
    });
    expect(row.passwordHash).toBe("");
    await api()
      .post(`/api/v1/console/signups/${id}/approve`)
      .set("Cookie", cookie)
      .expect(409);
  });

  it("creates nothing when a request is rejected, and keeps the note to staff", async () => {
    const slug = `${PREFIX}rejected`;
    const id = await confirmedSignup(slug);
    const cookie = await signInAs("MANAGER");

    await api()
      .post(`/api/v1/console/signups/${id}/reject`)
      .set("Cookie", cookie)
      .send({ note: "" })
      .expect(422);

    mail.clear();
    const answer = await api()
      .post(`/api/v1/console/signups/${id}/reject`)
      .set("Cookie", cookie)
      .send({ note: "Looks like spam" })
      .expect(200);
    expect(SignupDecisionResultSchema.parse(answer.body).signup).toMatchObject({
      state: "REJECTED",
      decisionNote: "Looks like spam",
    });

    expect(await owner.tenant.count({ where: { slug } })).toBe(0);
    const email = mail.to(`${slug}@example.test`).at(-1);
    expect(email?.subject).toBe("About your request to set up Console Test Ltd");
    expect(email?.text).not.toContain("spam");
  });

  it("undoes an approval whose address was taken in the meantime", async () => {
    const slug = `${PREFIX}clash`;
    const id = await confirmedSignup(slug);
    const cookie = await signInAs("MANAGER");
    await api()
      .post("/api/v1/console/organisations")
      .set("Cookie", cookie)
      .send({ name: "Got There First", slug, adminEmail: "first@example.test" })
      .expect(201);

    const answer = await api()
      .post(`/api/v1/console/signups/${id}/approve`)
      .set("Cookie", cookie)
      .expect(409);
    expect(answer.body.message).toContain("taken that address");

    // Still waiting, with its password, to be rejected instead.
    const row = await owner.signupRequest.findUniqueOrThrow({
      where: { id },
      select: { decision: true, passwordHash: true },
    });
    expect(row.decision).toBeNull();
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it("will not decide a request whose email was never confirmed", async () => {
    const slug = `${PREFIX}unconfirmed`;
    await api("localhost:4000")
      .post("/api/v1/signup")
      .send({
        firstName: "No",
        lastName: "Confirm",
        email: `${slug}@example.test`,
        password: PASSWORD,
        confirmPassword: PASSWORD,
        organisationName: "Unconfirmed Ltd",
        slug,
      })
      .expect(202);
    const row = await owner.signupRequest.findFirstOrThrow({
      where: { slug },
      select: { id: true },
    });
    const cookie = await signInAs("MANAGER");
    await api()
      .post(`/api/v1/console/signups/${row.id}/approve`)
      .set("Cookie", cookie)
      .expect(409);
    expect(await owner.tenant.count({ where: { slug } })).toBe(0);
  });
});

describe("staff", () => {
  it("invites somebody, who chooses a password with the link, once", async () => {
    const admin = await signInAs("SUPER_ADMIN");
    const email = `${PREFIX}newcomer@example.test`;

    const invited = await api()
      .post("/api/v1/console/staff")
      .set("Cookie", admin)
      .send({ email, firstName: "New", lastName: "Comer", role: "VIEWER" })
      .expect(201);
    const result = StaffInviteResultSchema.parse(invited.body);
    expect(result).toMatchObject({ emailed: true, staff: { status: "INVITED" } });

    const token = /\/set-password\/([A-Za-z0-9_-]+)/.exec(
      mail.to(email).at(-1)?.text ?? "",
    )?.[1];
    expect(mail.to(email).at(-1)?.text).toContain(`http://${CONSOLE}/set-password/`);
    if (!token) throw new Error("No set-password link was emailed.");

    // Not usable before the link is.
    await api()
      .post("/api/v1/console/auth/sign-in")
      .send({ email, password: PASSWORD })
      .expect(401);

    const preview = await api()
      .get(`/api/v1/console/auth/set-password/${token}`)
      .expect(200);
    expect(preview.body).toEqual({
      email,
      firstName: "New",
      lastName: "Comer",
      invitation: true,
    });

    // The link sets the password and no more: two-factor comes next, and
    // until it is set up the session opens nothing.
    const set = await api()
      .post("/api/v1/console/auth/set-password")
      .send({ token, password: PASSWORD, confirmPassword: PASSWORD })
      .expect(200);
    expect(ConsoleAuthStepSchema.parse(set.body)).toEqual({ state: "SETUP_REQUIRED" });
    const cookie = staffCookie(set.headers["set-cookie"]);
    await api().get("/api/v1/console/auth/me").set("Cookie", cookie).expect(401);
    expect(
      await owner.staff.findUniqueOrThrow({
        where: { email },
        select: { status: true, role: true },
      }),
    ).toEqual({ status: "ACTIVE", role: "VIEWER" });

    await api()
      .post("/api/v1/console/auth/set-password")
      .send({ token, password: PASSWORD, confirmPassword: PASSWORD })
      .expect(404);
    await api().get(`/api/v1/console/auth/set-password/${token}`).expect(404);

    // The same address twice is refused.
    await api()
      .post("/api/v1/console/staff")
      .set("Cookie", admin)
      .send({ email, firstName: "New", lastName: "Comer", role: "VIEWER" })
      .expect(409);
  });

  it("changes a role at once, and deactivating ends their sessions", async () => {
    const admin = await signInAs("SUPER_ADMIN");
    const viewer = await signInAs("VIEWER");
    const viewerRow = await owner.staff.findUniqueOrThrow({
      where: { email: emailOf("VIEWER") },
      select: { id: true },
    });

    await api().get("/api/v1/console/audit").set("Cookie", viewer).expect(403);
    const promoted = await api()
      .patch(`/api/v1/console/staff/${viewerRow.id}`)
      .set("Cookie", admin)
      .send({ role: "MANAGER" })
      .expect(200);
    expect(StaffMemberSchema.parse(promoted.body).role).toBe("MANAGER");
    // The session they already had now carries the new role.
    await api().get("/api/v1/console/audit").set("Cookie", viewer).expect(200);

    await api()
      .patch(`/api/v1/console/staff/${viewerRow.id}`)
      .set("Cookie", admin)
      .send({ role: "VIEWER", status: "DEACTIVATED" })
      .expect(200);
    await api().get("/api/v1/console/auth/me").set("Cookie", viewer).expect(401);
    await api()
      .post("/api/v1/console/auth/sign-in")
      .send({ email: emailOf("VIEWER"), password: PASSWORD })
      .expect(401);

    await api()
      .patch(`/api/v1/console/staff/${viewerRow.id}`)
      .set("Cookie", admin)
      .send({ status: "ACTIVE" })
      .expect(200);
  });

  it("will not let anybody change their own account", async () => {
    const admin = await signInAs("SUPER_ADMIN");
    const me = await owner.staff.findUniqueOrThrow({
      where: { email: emailOf("SUPER_ADMIN") },
      select: { id: true },
    });
    const own = await api()
      .patch(`/api/v1/console/staff/${me.id}`)
      .set("Cookie", admin)
      .send({ role: "VIEWER" })
      .expect(422);
    expect(own.body.message).toContain("your own");
  });

  it("answers a forgotten password the same whether or not the address is staff", async () => {
    await api()
      .post("/api/v1/console/auth/forgot-password")
      .send({ email: "nobody@example.test" })
      .expect(204);
    expect(mail.sent).toHaveLength(0);

    await api()
      .post("/api/v1/console/auth/forgot-password")
      .send({ email: emailOf("MANAGER") })
      .expect(204);
    expect(mail.to(emailOf("MANAGER")).at(-1)?.subject).toBe(
      "Reset your CoreLearn console password",
    );
  });
});

/**
 * The website's prices (DECISIONS 258): public to read, from anywhere; changed
 * only in the console, by managers and super admins, and every change a line
 * in the staff record saying what it replaced.
 */
describe("the website's prices", () => {
  let original: { teamPriceCents: number; freeUpTo: number };
  const setPrices = (data: { teamPriceCents: number; freeUpTo: number }) =>
    owner.websitePricing.update({ where: { id: "website" }, data });

  beforeAll(async () => {
    original = await owner.websitePricing.findUniqueOrThrow({
      where: { id: "website" },
      select: { teamPriceCents: true, freeUpTo: true },
    });
    // Known numbers, so the record's sentences can be checked word for word.
    await setPrices({ teamPriceCents: 400, freeUpTo: 10 });
  });

  afterAll(async () => {
    await setPrices(original);
  });

  it("are public at every address the website's server might ask from", async () => {
    // The bare API, the internal name the site uses on the server, an
    // organisation's address and the front door: no tenant, no session.
    for (const host of [
      "localhost:4000",
      "corelearn-api:4000",
      "northwind.localhost:3001",
      FRONT_DOOR,
    ]) {
      const response = await api(host).get("/api/v1/pricing").expect(200);
      expect(WebsitePricingSchema.parse(response.body)).toMatchObject({
        teamPriceCents: 400,
        freeUpTo: 10,
      });
    }
  });

  it("are seen by a viewer, who cannot change them", async () => {
    const viewer = await signInAs("VIEWER");
    const seen = await api()
      .get("/api/v1/console/pricing")
      .set("Cookie", viewer)
      .expect(200);
    expect(ConsolePricingSchema.parse(seen.body).pricing).toMatchObject({
      teamPriceCents: 400,
      freeUpTo: 10,
    });
    await api()
      .put("/api/v1/console/pricing")
      .set("Cookie", viewer)
      .send({ teamPriceCents: 500, freeUpTo: 5 })
      .expect(403);
  });

  it("are changed by a manager, on the website and in the record", async () => {
    const manager = await signInAs("MANAGER");
    const saved = await api()
      .put("/api/v1/console/pricing")
      .set("Cookie", manager)
      .send({ teamPriceCents: 450, freeUpTo: 25 })
      .expect(200);
    const body = ConsolePricingSchema.parse(saved.body);
    expect(body.pricing).toMatchObject({ teamPriceCents: 450, freeUpTo: 25 });
    expect(body.history[0]).toMatchObject({
      staffEmail: emailOf("MANAGER"),
      action: "pricing.update",
      targetType: "pricing",
      summary:
        "Changed the Team price from $4 to $4.50 and the free plan from 10 people to 25 people",
    });

    const site = await api("corelearn-api:4000").get("/api/v1/pricing").expect(200);
    expect(site.body).toMatchObject({ teamPriceCents: 450, freeUpTo: 25 });
  });

  it("records only what changed, and nothing for a save that changes nothing", async () => {
    const admin = await signInAs("SUPER_ADMIN");
    await setPrices({ teamPriceCents: 450, freeUpTo: 25 });
    const before = await owner.staffAuditEvent.count({
      where: { targetType: "pricing" },
    });

    await api()
      .put("/api/v1/console/pricing")
      .set("Cookie", admin)
      .send({ teamPriceCents: 450, freeUpTo: 25 })
      .expect(200);
    expect(await owner.staffAuditEvent.count({ where: { targetType: "pricing" } })).toBe(
      before,
    );

    const saved = await api()
      .put("/api/v1/console/pricing")
      .set("Cookie", admin)
      .send({ teamPriceCents: 450, freeUpTo: 1 })
      .expect(200);
    expect(ConsolePricingSchema.parse(saved.body).history[0]?.summary).toBe(
      "Changed the free plan from 25 people to 1 person",
    );
  });

  it("refuses a price the website could not print", async () => {
    const manager = await signInAs("MANAGER");
    for (const body of [
      { teamPriceCents: 0, freeUpTo: 10 },
      { teamPriceCents: 100_000, freeUpTo: 10 },
      { teamPriceCents: 4.5, freeUpTo: 10 },
      { teamPriceCents: 400, freeUpTo: 0 },
      { teamPriceCents: 400, freeUpTo: 1001 },
      { teamPriceCents: 400 },
    ]) {
      await api()
        .put("/api/v1/console/pricing")
        .set("Cookie", manager)
        .send(body)
        .expect(422);
    }
  });
});

describe("what the application role cannot do", () => {
  let appRole: PrismaClient;

  beforeAll(() => {
    const url = process.env.APP_DATABASE_URL;
    if (!url) throw new Error("APP_DATABASE_URL is not set.");
    appRole = createAppClient({ connectionString: url });
  });

  afterAll(async () => {
    await appRole.$disconnect();
  });

  it("cannot read a staff table or a sign-up request", async () => {
    await expect(appRole.staff.findMany()).rejects.toThrow(/permission denied/);
    await expect(appRole.staffSession.findMany()).rejects.toThrow(/permission denied/);
    await expect(appRole.staffAuditEvent.findMany()).rejects.toThrow(/permission denied/);
    await expect(appRole.signupRequest.findMany()).rejects.toThrow(/permission denied/);
  });

  it("reads the website's prices only through their function, and cannot change them", async () => {
    await expect(appRole.websitePricing.findMany()).rejects.toThrow(/permission denied/);
    await expect(
      appRole.websitePricing.update({
        where: { id: "website" },
        data: { teamPriceCents: 1 },
      }),
    ).rejects.toThrow(/permission denied/);
    const rows = await appRole.$queryRaw<{ team_price_cents: number }[]>`
      SELECT team_price_cents FROM app_website_pricing()`;
    expect(rows).toHaveLength(1);
  });

  it("cannot switch an organisation on or off, even its own", async () => {
    const northwind = await owner.tenant.findUniqueOrThrow({
      where: { slug: "northwind" },
      select: { id: true },
    });
    await expect(
      appRole.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.tenant_id', ${northwind.id}, true)`;
        await tx.tenant.update({
          where: { id: northwind.id },
          data: { status: "SUSPENDED" },
        });
      }),
    ).rejects.toThrow(/permission denied/);
  });

  it("gains nothing from the console role until it takes it on", async () => {
    // Without SET ROLE: one organisation at most, and here none is set.
    expect(await appRole.tenant.count()).toBe(0);
  });
});

describe("an organisation's administrator", () => {
  it("cannot hand out the old staff role by inviting somebody with it", async () => {
    const login = await api("northwind.localhost:3001")
      .post("/api/v1/auth/login")
      .send({ email: PEOPLE.admin, password: DEMO_PASSWORD })
      .expect(200);
    await api("northwind.localhost:3001")
      .post("/api/v1/users/invite")
      .set("Cookie", sessionCookie(login.headers["set-cookie"]))
      .send({
        emails: [`${PREFIX}escalate@northwind.example`],
        role: "SUPER_ADMIN",
        groupIds: [],
      })
      .expect(422);
  });
});
