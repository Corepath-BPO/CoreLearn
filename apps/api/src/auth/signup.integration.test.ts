import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { SignupConfirmedSchema, SlugAvailabilitySchema } from "@corelearn/contracts";
import { createOwnerClient, type PrismaClient } from "@corelearn/database";

import { MAIL_TRANSPORT, type MemoryTransport } from "../mail/transport.js";
import { createTestApp, newClientIp } from "../test/app-fixture.js";

/**
 * Signing up, from the form to a confirmed request waiting for CoreLearn.
 *
 * Against the real database, because what matters here is in it: that a
 * request is reachable only through its functions, and that confirming one
 * creates nothing. What staff then do with it — approving, which creates the
 * organisation — is the console's, and tested with the console (DECISIONS
 * 230). The link is followed on the front door (DECISIONS 227).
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
  await owner.signupRequest.deleteMany({ where: { slug: { startsWith: PREFIX } } });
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
  await app?.close();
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
    expect(email?.subject).toBe("Confirm your email to set up Signup Test Ltd");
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
  it("confirms the email, says the request is waiting, and creates nothing", async () => {
    const slug = `${PREFIX}confirmed`;
    const token = await signUp(slug);

    const answer = await api(FRONT_DOOR)
      .post("/api/v1/signup/confirm")
      .send({ token })
      .expect(200);

    expect(SignupConfirmedSchema.parse(answer.body)).toEqual({
      email: `${slug}@example.test`,
      organisationName: "Signup Test Ltd",
      address: `${slug}.localhost:3001`,
    });

    // Nobody is signed in, and nothing exists to sign in to.
    expect(answer.headers["set-cookie"]).toBeUndefined();
    expect(await owner.tenant.count({ where: { slug } })).toBe(0);
    await api(`${slug}.localhost:3001`).get("/api/v1/settings").expect(404);

    // The request is confirmed and undecided: the console's queue.
    const row = await owner.signupRequest.findFirstOrThrow({
      where: { slug },
      select: { confirmedAt: true, decision: true },
    });
    expect(row.confirmedAt).not.toBeNull();
    expect(row.decision).toBeNull();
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

  it("lets two people ask for one address; which gets it is staff's decision", async () => {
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
    await api(FRONT_DOOR)
      .post("/api/v1/signup/confirm")
      .send({ token: token("second@example.test") })
      .expect(200);
  });

  it("refuses a token nobody issued", async () => {
    await api(FRONT_DOOR)
      .post("/api/v1/signup/confirm")
      .send({ token: "made-up" })
      .expect(404);
  });
});
