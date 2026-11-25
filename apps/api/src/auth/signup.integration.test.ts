import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import {
  DEFAULT_CERTIFICATE_DESIGN,
  SessionSchema,
  SignupConfirmedSchema,
  SlugAvailabilitySchema,
} from "@corelearn/contracts";
import { createOwnerClient, type PrismaClient } from "@corelearn/database";

import { MAIL_TRANSPORT, type MemoryTransport } from "../mail/transport.js";
import { createTestApp, newClientIp, sessionCookie } from "../test/app-fixture.js";

/**
 * Signing up, from the form to a signed-in administrator on a new address.
 *
 * Against the real database, because what matters here is in it: that a
 * request is reachable only through its functions, that the organisation is
 * created under its own id or not at all, and that a session made on one
 * organisation's address is no use on another's.
 *
 * The link is followed on the front door, and the new address trades the
 * handoff it answers with for the session (DECISIONS 227).
 */

const FRONT_DOOR = "app.localhost:3001";

const PREFIX = "signup-test-";
const PASSWORD = "a long enough password";

let app: INestApplication;
let mail: MemoryTransport;
let owner: PrismaClient;

const api = (host = "localhost:4000") => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    get: (url: string) => agent.get(url).set("X-Forwarded-For", ip).set("Host", host),
    post: (url: string) => agent.post(url).set("X-Forwarded-For", ip).set("Host", host),
  };
};

const form = (slug: string, email = `${slug}@example.test`) => ({
  firstName: "Ada",
  lastName: "Owner",
  email,
  password: PASSWORD,
  confirmPassword: PASSWORD,
  organisationName: "Signup Test Ltd",
  slug,
});

/** Asks for an organisation and returns the token from the email. */
async function signUp(slug: string): Promise<string> {
  await api().post("/api/v1/signup").send(form(slug)).expect(202);
  const email = mail.to(`${slug}@example.test`).at(-1);
  const link = /https?:\/\/\S+\/signup\/confirm\/([A-Za-z0-9_-]+)/.exec(
    email?.text ?? "",
  );
  if (!link?.[1])
    throw new Error(`No confirmation link in: ${email?.text ?? "(no email)"}`);
  return link[1];
}

async function removeTestOrganisations(): Promise<void> {
  const tenants = await owner.tenant.findMany({
    where: { slug: { startsWith: PREFIX } },
    select: { id: true },
  });
  const ids = tenants.map((tenant) => tenant.id);
  await owner.certificate.deleteMany({ where: { tenantId: { in: ids } } });
  await owner.tenant.deleteMany({ where: { id: { in: ids } } });
}

beforeAll(async () => {
  app = await createTestApp();
  mail = app.get(MAIL_TRANSPORT);
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  owner = createOwnerClient({ connectionString: url });
  await removeTestOrganisations();
});

afterAll(async () => {
  await removeTestOrganisations();
  await owner.$disconnect();
  await app.close();
});

beforeEach(() => {
  mail.clear();
});

describe("choosing an address", () => {
  it.each([
    ["signup-test-free", true, null],
    ["northwind", false, "That address is taken. Try another."],
    ["admin", false, "That address is reserved. Try another."],
    ["ab", false, "Use at least 3 characters"],
    ["Not_A_Slug", false, "Use lowercase letters, numbers and single hyphens."],
  ])("%s", async (slug, available, reason) => {
    const response = await api()
      .get(`/api/v1/signup/availability?slug=${slug}`)
      .expect(200);
    expect(SlugAvailabilitySchema.parse(response.body)).toEqual({
      slug: slug.toLowerCase(),
      available,
      reason,
    });
  });

  it("is answered outside any organisation, so it works where none exists", async () => {
    // Anything else at an address with no organisation is a 404.
    await api("no-such-org.corelearn.app").get("/api/v1/settings").expect(404);
    await api("no-such-org.corelearn.app")
      .get("/api/v1/signup/availability?slug=anything")
      .expect(200);
  });
});

describe("asking for an organisation", () => {
  it("emails a link on the front door, names the address to come, and creates nothing yet", async () => {
    const slug = `${PREFIX}asked`;
    await api().post("/api/v1/signup").send(form(slug)).expect(202);

    const [email] = mail.to(`${slug}@example.test`);
    expect(email?.subject).toBe("Confirm your email to create Signup Test Ltd");
    // Not the new address: it has no certificate until the organisation exists.
    expect(email?.text).toContain(`http://${FRONT_DOOR}/signup/confirm/`);
    expect(email?.text).not.toContain(`http://${slug}.localhost:3001/signup/confirm/`);
    expect(email?.text).toContain(`${slug}.localhost:3001`);
    expect(await owner.tenant.count({ where: { slug } })).toBe(0);
  });

  it("refuses an address that is taken, against the field", async () => {
    const response = await api()
      .post("/api/v1/signup")
      .send(form("northwind"))
      .expect(422);
    expect(response.body.fieldErrors).toEqual({
      slug: ["That address is taken. Try another."],
    });
    expect(mail.sent).toHaveLength(0);
  });

  it("refuses passwords that do not match", async () => {
    await api()
      .post("/api/v1/signup")
      .send({ ...form(`${PREFIX}typo`), confirmPassword: "something else entirely" })
      .expect(422);
  });

  it("keeps the request where the application role cannot read it", async () => {
    await signUp(`${PREFIX}hidden`);
    const row = await owner.signupRequest.findFirstOrThrow({
      where: { slug: `${PREFIX}hidden` },
      select: { passwordHash: true, tokenHash: true },
    });
    // Hashed, both: the password with argon2, the token with sha256.
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);
    expect(row.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("following the link", () => {
  /** Confirms on the front door, and trades the handoff at the new address. */
  async function confirmAndContinue(slug: string, token: string) {
    const answer = await api(FRONT_DOOR)
      .post("/api/v1/signup/confirm")
      .send({ token })
      .expect(200);
    const confirmed = SignupConfirmedSchema.parse(answer.body);
    const session = await api(`${slug}.localhost:3001`)
      .post("/api/v1/auth/handoff")
      .send({ token: confirmed.token })
      .expect(200);
    return { answer, confirmed, session };
  }

  it("creates the organisation and hands its administrator on to its own address, signed in", async () => {
    const slug = `${PREFIX}created`;
    const token = await signUp(slug);

    const { answer, confirmed, session } = await confirmAndContinue(slug, token);

    // The front door creates it and says where to go; no session is made there.
    expect(confirmed.organisation).toEqual({
      slug,
      name: "Signup Test Ltd",
      url: `http://${slug}.localhost:3001`,
    });
    expect(answer.headers["set-cookie"]).toBeUndefined();

    // Its own address trades the handoff for a session.
    const signedIn = SessionSchema.parse(session.body);
    expect(signedIn.tenant).toMatchObject({ name: "Signup Test Ltd", slug });
    expect(signedIn.user).toMatchObject({ firstName: "Ada", role: "ADMIN" });
    expect(signedIn.permissions).toContain("settings:manage");

    // The cookie works on the new address, and nowhere else.
    const cookie = sessionCookie(session.headers["set-cookie"]);
    await api(`${slug}.localhost:3001`)
      .get("/api/v1/auth/me")
      .set("Cookie", cookie)
      .expect(200);
    await api("northwind.localhost:3001")
      .get("/api/v1/auth/me")
      .set("Cookie", cookie)
      .expect(401);

    // It starts with a certificate its first course can award.
    const templates = await api(`${slug}.localhost:3001`)
      .get("/api/v1/certificates/templates")
      .set("Cookie", cookie)
      .expect(200);
    expect(templates.body).toEqual([
      {
        id: expect.any(String),
        name: "Certificate of completion",
        expiresAfterDays: null,
        design: DEFAULT_CERTIFICATE_DESIGN,
      },
    ]);

    // And the password chosen on the form signs them in from now on.
    await api(`${slug}.localhost:3001`)
      .post("/api/v1/auth/login")
      .send({ email: `${slug}@example.test`, password: PASSWORD })
      .expect(200);
  });

  it("makes a handoff that is no use at any other organisation's address", async () => {
    const slug = `${PREFIX}handoff`;
    const token = await signUp(slug);

    const answer = await api(FRONT_DOOR)
      .post("/api/v1/signup/confirm")
      .send({ token })
      .expect(200);
    const { token: handoff } = SignupConfirmedSchema.parse(answer.body);

    // Another organisation cannot see it, and trying does not spend it.
    const elsewhere = await api("northwind.localhost:3001")
      .post("/api/v1/auth/handoff")
      .send({ token: handoff })
      .expect(422);
    expect(elsewhere.headers["set-cookie"]).toBeUndefined();
    await api(`${slug}.localhost:3001`)
      .post("/api/v1/auth/handoff")
      .send({ token: handoff })
      .expect(200);
  });

  it("works once", async () => {
    const slug = `${PREFIX}once`;
    const token = await signUp(slug);
    await api(FRONT_DOOR).post("/api/v1/signup/confirm").send({ token }).expect(200);

    const again = await api(FRONT_DOOR)
      .post("/api/v1/signup/confirm")
      .send({ token })
      .expect(404);
    expect(again.body.message).toContain("expired or has already been used");
  });

  it("tells the second of two people who asked for one address that it went", async () => {
    const slug = `${PREFIX}race`;
    await api().post("/api/v1/signup").send(form(slug, "first@example.test")).expect(202);
    await api()
      .post("/api/v1/signup")
      .send(form(slug, "second@example.test"))
      .expect(202);
    const token = (address: string) =>
      /\/signup\/confirm\/([A-Za-z0-9_-]+)/.exec(
        mail.to(address).at(-1)?.text ?? "",
      )?.[1] ?? "";

    await api(FRONT_DOOR)
      .post("/api/v1/signup/confirm")
      .send({ token: token("first@example.test") })
      .expect(200);
    const second = await api(FRONT_DOOR)
      .post("/api/v1/signup/confirm")
      .send({ token: token("second@example.test") })
      .expect(409);
    expect(second.body.message).toContain("Somebody took that address");
  });

  it("refuses a token nobody issued", async () => {
    await api(FRONT_DOOR)
      .post("/api/v1/signup/confirm")
      .send({ token: "made-up" })
      .expect(404);
  });
});
