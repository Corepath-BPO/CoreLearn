import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import {
  FrontDoorSignInSchema,
  SessionSchema,
  type FrontDoorSignIn,
} from "@corelearn/contracts";
import {
  createOwnerClient,
  hashPassword,
  type PrismaClient,
  type UserStatus,
} from "@corelearn/database";

import {
  DEMO_PASSWORD,
  PEOPLE,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { ORGANISATION_DEFAULTS } from "../tenancy/organisation-defaults.js";

/**
 * Signing in on the bare domain, and the handoff to an organisation's own
 * address. Against the real database, because the claims are about it: that
 * the password is checked inside each organisation, that the answer names
 * only what the password opens, and that a handoff made for one organisation
 * is invisible at another's. See docs/DECISIONS.md 212.
 *
 * Two organisations are made here beside Northwind. Northwind's administrator
 * has an account at both, with the same password at Alder and a different one
 * at Birch, so "at more than one" and "opens only some" are both real.
 */

const PREFIX = "front-door-test-";
const ALDER = `${PREFIX}alder`;
const BIRCH = `${PREFIX}birch`;
const BIRCH_PASSWORD = "a different long password";

let app: INestApplication;
let owner: PrismaClient;

/** Signing in on the bare domain. The host is beside the point: it belongs to no organisation. */
const frontDoor = (host = "corelearn.app") => {
  const ip = newClientIp();
  return {
    signIn: (body: object) =>
      request(app.getHttpServer())
        .post("/api/v1/front-door/sign-in")
        .set("X-Forwarded-For", ip)
        .set("Host", host)
        .send(body),
    forgotPassword: (body: object) =>
      request(app.getHttpServer())
        .post("/api/v1/front-door/forgot-password")
        .set("X-Forwarded-For", ip)
        .set("Host", host)
        .send(body),
  };
};

/** Somewhere at one organisation's own address. */
const at = (slug: string) => {
  const ip = newClientIp();
  const host = `${slug}.corelearn.app`;
  return {
    get: (url: string) =>
      request(app.getHttpServer()).get(url).set("X-Forwarded-For", ip).set("Host", host),
    post: (url: string) =>
      request(app.getHttpServer()).post(url).set("X-Forwarded-For", ip).set("Host", host),
  };
};

async function signInOnTheBareDomain(body: object): Promise<FrontDoorSignIn> {
  const response = await frontDoor().signIn(body).expect(200);
  return FrontDoorSignInSchema.parse(response.body);
}

/** A token for `email` at the one organisation `password` opens. */
async function handoffFor(email: string, password = DEMO_PASSWORD): Promise<string> {
  const answer = await signInOnTheBareDomain({ email, password });
  if (answer.kind !== "continue") throw new Error(`Expected one organisation: ${email}`);
  return answer.token;
}

async function organisation(slug: string, name: string): Promise<string> {
  const tenant = await owner.tenant.create({
    data: { id: `tnt_${slug}`, name, slug, ...ORGANISATION_DEFAULTS },
    select: { id: true },
  });
  return tenant.id;
}

async function person(
  tenantId: string,
  email: string,
  password: string | null,
  status: UserStatus = "ACTIVE",
): Promise<void> {
  await owner.user.create({
    data: {
      tenantId,
      email,
      firstName: "Freeman",
      lastName: "Elsewhere",
      avatarUrl: null,
      passwordHash: password === null ? null : await hashPassword(password),
      role: "LEARNER",
      status,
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
  });
}

async function removeTestOrganisations(): Promise<void> {
  await owner.tenant.deleteMany({ where: { slug: { startsWith: PREFIX } } });
}

beforeAll(async () => {
  app = await createTestApp();
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  owner = createOwnerClient({ connectionString: url });
  await removeTestOrganisations();

  const alder = await organisation(ALDER, "Alder Partners");
  const birch = await organisation(BIRCH, "Birch Holdings");
  await person(alder, PEOPLE.admin, DEMO_PASSWORD);
  await person(birch, PEOPLE.admin, BIRCH_PASSWORD);
  // Invited to Alder and never set up, which is no account to offer.
  await person(alder, PEOPLE.learner, null, "INVITED");
});

afterAll(async () => {
  await removeTestOrganisations();
  await owner.$disconnect();
  await app?.close();
});

describe("signing in on the bare domain", () => {
  it("goes straight on for an address at one organisation", async () => {
    const answer = await signInOnTheBareDomain({
      email: PEOPLE.learner,
      password: DEMO_PASSWORD,
    });

    expect(answer).toMatchObject({
      kind: "continue",
      organisation: {
        slug: "northwind",
        name: "Northwind Group",
        url: "http://northwind.localhost:3001",
      },
    });
  });

  it("reads the address case-insensitively, as signing in anywhere does", async () => {
    const answer = await signInOnTheBareDomain({
      email: PEOPLE.learner.toUpperCase(),
      password: DEMO_PASSWORD,
    });
    expect(answer.kind).toBe("continue");
  });

  it("offers a choice of the organisations the password opens, and only those", async () => {
    const answer = await signInOnTheBareDomain({
      email: PEOPLE.admin,
      password: DEMO_PASSWORD,
    });

    // Birch has this address too, with another password: not on the list.
    expect(answer).toEqual({
      kind: "choose",
      organisations: [
        { slug: ALDER, name: "Alder Partners", url: `http://${ALDER}.localhost:3001` },
        {
          slug: "northwind",
          name: "Northwind Group",
          url: "http://northwind.localhost:3001",
        },
      ],
    });
  });

  it("goes on to the organisation chosen, checking the password again", async () => {
    const answer = await signInOnTheBareDomain({
      email: PEOPLE.admin,
      password: DEMO_PASSWORD,
      organisation: ALDER,
    });

    expect(answer.kind).toBe("continue");
    expect(answer.kind === "continue" && answer.organisation.slug).toBe(ALDER);
  });

  it("opens the organisation another password belongs to, on its own", async () => {
    const answer = await signInOnTheBareDomain({
      email: PEOPLE.admin,
      password: BIRCH_PASSWORD,
    });

    expect(answer.kind === "continue" && answer.organisation.slug).toBe(BIRCH);
  });

  it("refuses a choice of an organisation the password does not open", async () => {
    // Birch is real and the address is there, but not with this password —
    // so choosing it is the same as a wrong password.
    await frontDoor()
      .signIn({ email: PEOPLE.admin, password: DEMO_PASSWORD, organisation: BIRCH })
      .expect(401);
  });

  it("answers exactly as signing in at an address does, for a wrong password and an unknown address", async () => {
    const wrongPassword = await frontDoor()
      .signIn({ email: PEOPLE.admin, password: "definitely-not-the-password" })
      .expect(401);
    const unknownAddress = await frontDoor()
      .signIn({ email: "nobody@nowhere.example", password: DEMO_PASSWORD })
      .expect(401);
    const onlyInvited = await frontDoor()
      .signIn({ email: PEOPLE.learner, password: "definitely-not-the-password" })
      .expect(401);
    const atAnAddress = await at("northwind")
      .post("/api/v1/auth/login")
      .send({ email: PEOPLE.admin, password: "definitely-not-the-password" })
      .expect(401);

    // Byte for byte. A difference anywhere is a way to find out who works where.
    expect(wrongPassword.body).toEqual(atAnAddress.body);
    expect(unknownAddress.body).toEqual(atAnAddress.body);
    expect(onlyInvited.body).toEqual(atAnAddress.body);
  });

  it("sets no cookie on the bare domain, which has no session to give", async () => {
    const response = await frontDoor()
      .signIn({ email: PEOPLE.learner, password: DEMO_PASSWORD })
      .expect(200);
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("is answered outside every organisation, whatever the address", async () => {
    // Anything else at an address with no organisation is a 404.
    await at("no-such-org").get("/api/v1/auth/me").expect(404);
    await frontDoor("no-such-org.corelearn.app")
      .signIn({ email: PEOPLE.learner, password: DEMO_PASSWORD })
      .expect(200);
  });
});

describe("the handoff", () => {
  it("is traded at the organisation's own address for a session there", async () => {
    const token = await handoffFor(PEOPLE.learner);

    const response = await at("northwind")
      .post("/api/v1/auth/handoff")
      .send({ token })
      .expect(200);

    const session = SessionSchema.parse(response.body);
    expect(session.user.email).toBe(PEOPLE.learner);
    expect(session.tenant.slug).toBe("northwind");

    // And it is a real session: the cookie it set signs the next request in.
    const cookie = sessionCookie(response.headers["set-cookie"]);
    const me = await at("northwind").get("/api/v1/auth/me").set("Cookie", cookie);
    expect(me.status).toBe(200);
    expect(SessionSchema.parse(me.body).user.email).toBe(PEOPLE.learner);
  });

  it("works once", async () => {
    const token = await handoffFor(PEOPLE.learner);

    await at("northwind").post("/api/v1/auth/handoff").send({ token }).expect(200);
    const again = await at("northwind")
      .post("/api/v1/auth/handoff")
      .send({ token })
      .expect(422);

    expect(again.body.code).toBe("NOT_ALLOWED");
    expect(again.headers["set-cookie"]).toBeUndefined();
  });

  it("is no use at another organisation's address, and is not spent by trying", async () => {
    const token = await handoffFor(PEOPLE.learner);

    // Alder cannot see a handoff Northwind made — the policy hides the row —
    // so this is the same answer as a token nobody issued.
    const elsewhere = await at(ALDER)
      .post("/api/v1/auth/handoff")
      .send({ token })
      .expect(422);
    expect(elsewhere.headers["set-cookie"]).toBeUndefined();

    await at("northwind").post("/api/v1/auth/handoff").send({ token }).expect(200);
  });

  it("expires", async () => {
    const token = await handoffFor(PEOPLE.learner);
    await owner.signInHandoff.updateMany({
      where: { usedAt: null },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });

    await at("northwind").post("/api/v1/auth/handoff").send({ token }).expect(422);
  });

  it("refuses a token nobody issued, in the same words", async () => {
    const token = await handoffFor(PEOPLE.learner);
    await at("northwind").post("/api/v1/auth/handoff").send({ token }).expect(200);

    const spent = await at("northwind").post("/api/v1/auth/handoff").send({ token });
    const invented = await at("northwind")
      .post("/api/v1/auth/handoff")
      .send({ token: "not-a-token-anybody-issued" });

    expect(invented.status).toBe(422);
    expect(invented.body).toEqual(spent.body);
  });

  it("is stored as a hash, never as the token", async () => {
    const token = await handoffFor(PEOPLE.learner);
    const stored = await owner.signInHandoff.findMany({ select: { tokenHash: true } });

    expect(stored.length).toBeGreaterThan(0);
    expect(stored.map((row) => row.tokenHash)).not.toContain(token);
  });
});

describe("forgetting a password on the bare domain", () => {
  it("starts a reset at every organisation the address is at", async () => {
    const before = await owner.passwordResetToken.count({
      where: { user: { email: PEOPLE.admin } },
    });

    await frontDoor().forgotPassword({ email: PEOPLE.admin }).expect(204);

    // Northwind, Alder and Birch: each sends its own email, from its own outbox.
    const resets = await owner.passwordResetToken.findMany({
      where: { user: { email: PEOPLE.admin } },
      select: { tenant: { select: { slug: true } } },
      orderBy: { createdAt: "desc" },
      take: 3,
    });
    expect(
      await owner.passwordResetToken.count({ where: { user: { email: PEOPLE.admin } } }),
    ).toBe(before + 3);
    expect(resets.map((reset) => reset.tenant.slug).sort()).toEqual(
      [ALDER, BIRCH, "northwind"].sort(),
    );
  });

  it("answers the same for an address nobody has", async () => {
    const response = await frontDoor()
      .forgotPassword({ email: "nobody@nowhere.example" })
      .expect(204);
    expect(response.body).toEqual({});
  });
});
