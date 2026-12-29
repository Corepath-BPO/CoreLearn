import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { FrontDoorSignInSchema } from "@corelearn/contracts";
import { createOwnerClient, hashPassword, type PrismaClient } from "@corelearn/database";

import { createTestApp } from "../test/app-fixture.js";
import { ORGANISATION_DEFAULTS } from "../tenancy/organisation-defaults.js";
import { NETWORK_FAILURES_ALLOWED } from "./sign-in-failures.js";

/**
 * A contact centre's floor signing in at the start of a shift, from one
 * internet address (COR-69, F-09; DECISIONS 310).
 *
 * The claim is two-sided. A hundred people, some of them mistyping first, all
 * get in, at the organisation's address and at the bare domain. And the same
 * address still cannot guess: not at one account, and not a few passwords at
 * each of many.
 *
 * Each describe has an address of its own from 192.0.2.0/24 (TEST-NET-1), so
 * nothing here shares a count with newClientIp's 203.0.113.0/24 or the other
 * files' 198.51.100.0/24.
 */

const PREFIX = "office-test-";
const SLUG = `${PREFIX}floor`;
const HOST = `${SLUG}.corelearn.app`;
const PASSWORD = "the shift starts at eight";
const OFFICE_SIZE = 100;
/** One person in five mistypes their password once before getting it right. */
const MISTYPES_EVERY = 5;
/** People pressing Enter at the same moment. */
const AT_ONCE = 10;

let app: INestApplication;
let owner: PrismaClient;

const agent = (n: number) => `agent-${String(n).padStart(3, "0")}@floor.example`;

const from = (ip: string, host = HOST) => ({
  post: (url: string) =>
    request(app.getHttpServer()).post(url).set("X-Forwarded-For", ip).set("Host", host),
});

/** Runs `work` for every n in [0, count), `AT_ONCE` at a time. */
async function inBatches<T>(
  count: number,
  work: (n: number) => Promise<T>,
): Promise<T[]> {
  const results: T[] = [];
  for (let start = 0; start < count; start += AT_ONCE) {
    const batch = Array.from({ length: Math.min(AT_ONCE, count - start) }, (_, i) =>
      work(start + i),
    );
    results.push(...(await Promise.all(batch)));
  }
  return results;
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

  const tenant = await owner.tenant.create({
    data: {
      id: `tnt_${SLUG}`,
      name: "Floor Contact Centre",
      slug: SLUG,
      ...ORGANISATION_DEFAULTS,
    },
    select: { id: true },
  });
  // One hash for everybody: what is under test is signing in, not seeding.
  const passwordHash = await hashPassword(PASSWORD);
  await owner.user.createMany({
    data: Array.from({ length: OFFICE_SIZE }, (_, n) => ({
      tenantId: tenant.id,
      email: agent(n),
      firstName: "Agent",
      lastName: String(n),
      avatarUrl: null,
      passwordHash,
      role: "LEARNER" as const,
      status: "ACTIVE" as const,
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
    })),
  });
}, 60_000);

afterAll(async () => {
  await removeTestOrganisations();
  await owner?.$disconnect();
  await app?.close();
});

describe("a hundred people on one connection", () => {
  it("all sign in at the organisation's address within a minute, a fifth after a typo", async () => {
    const office = from("192.0.2.10");
    const started = Date.now();

    const statuses = await inBatches(OFFICE_SIZE, async (n) => {
      if (n % MISTYPES_EVERY === 0) {
        await office
          .post("/api/v1/auth/login")
          .send({ email: agent(n), password: "the shift starts at 8" })
          .expect(401);
      }
      const answer = await office
        .post("/api/v1/auth/login")
        .send({ email: agent(n), password: PASSWORD });
      return answer.status;
    });

    expect(statuses).toEqual(Array.from({ length: OFFICE_SIZE }, () => 200));
    expect(Date.now() - started).toBeLessThan(60_000);
  }, 60_000);

  it("all sign in at the bare domain and are handed off, within a minute, a fifth after a typo", async () => {
    const ip = "192.0.2.11";
    const bareDomain = from(ip, "corelearn.app");
    const office = from(ip);
    const started = Date.now();

    const statuses = await inBatches(OFFICE_SIZE, async (n) => {
      if (n % MISTYPES_EVERY === 0) {
        await bareDomain
          .post("/api/v1/front-door/sign-in")
          .send({ email: agent(n), password: "the shift starts at 8" })
          .expect(401);
      }
      const signedIn = await bareDomain
        .post("/api/v1/front-door/sign-in")
        .send({ email: agent(n), password: PASSWORD });
      if (signedIn.status !== 200) return signedIn.status;
      const answer = FrontDoorSignInSchema.parse(signedIn.body);
      if (answer.kind !== "continue") return -1;
      const handedOff = await office
        .post("/api/v1/auth/handoff")
        .send({ token: answer.token });
      return handedOff.status;
    });

    expect(statuses).toEqual(Array.from({ length: OFFICE_SIZE }, () => 200));
    expect(Date.now() - started).toBeLessThan(60_000);
  }, 60_000);
});

describe("guessing from one connection", () => {
  it("is refused after a few passwords at each of many accounts, even with a right one", async () => {
    const guesser = from("192.0.2.20");
    // Three guesses an account: never near any one account's ten.
    for (let n = 0; n < NETWORK_FAILURES_ALLOWED; n += 1) {
      await guesser
        .post("/api/v1/auth/login")
        .send({ email: agent(Math.floor(n / 3)), password: `guess ${String(n)}` })
        .expect(401);
    }

    // Refused before any password is checked, so a right one is no way through.
    const refused = await guesser
      .post("/api/v1/auth/login")
      .send({ email: agent(99), password: PASSWORD })
      .expect(429);
    expect(refused.body.code).toBe("TOO_MANY_REQUESTS");
    expect(refused.body.message).toMatch(/from your network/);

    // The bare domain shares the count, so it is not seventy-five more.
    await from("192.0.2.20", "corelearn.app")
      .post("/api/v1/front-door/sign-in")
      .send({ email: agent(98), password: PASSWORD })
      .expect(429);

    // Another connection, and the people on it, are not affected. If `trust
    // proxy` were wrong, both would be the load balancer, and this a 429.
    await from("192.0.2.21")
      .post("/api/v1/auth/login")
      .send({ email: agent(99), password: PASSWORD })
      .expect(200);
  }, 60_000);

  it("is refused in the same words whether or not the account exists", async () => {
    const guesser = from("192.0.2.22");
    for (let n = 0; n < NETWORK_FAILURES_ALLOWED; n += 1) {
      await guesser
        .post("/api/v1/auth/login")
        .send({ email: `nobody-${String(n)}@floor.example`, password: "guess" })
        .expect(401);
    }
    const existing = await guesser
      .post("/api/v1/auth/login")
      .send({ email: agent(0), password: "guess" })
      .expect(429);
    const unknown = await guesser
      .post("/api/v1/auth/login")
      .send({ email: "nobody-at-all@floor.example", password: "guess" })
      .expect(429);
    expect(existing.body).toEqual(unknown.body);
  }, 60_000);

  it("is refused after ten at one account, and the office's other people still get in", async () => {
    const office = from("192.0.2.23");
    for (let i = 0; i < 10; i += 1) {
      await office
        .post("/api/v1/auth/login")
        .send({ email: agent(50), password: `guess ${String(i)}` })
        .expect(401);
    }
    const refused = await office
      .post("/api/v1/auth/login")
      .send({ email: agent(50), password: PASSWORD })
      .expect(429);
    expect(refused.body.message).toMatch(/for this address/);

    await office
      .post("/api/v1/auth/login")
      .send({ email: agent(51), password: PASSWORD })
      .expect(200);
  }, 60_000);
});

describe("the per-address limit on requests", () => {
  it("still refuses a flood, past two hundred a minute", async () => {
    // Made-up handoff tokens: no password is checked, so this is the
    // throttler alone. Every sign-in route has the same two hundred.
    const flood = from("192.0.2.30");
    for (let i = 0; i < 200; i += 1) {
      const answer = await flood
        .post("/api/v1/auth/handoff")
        .send({ token: `not-a-real-token-${String(i).padStart(40, "0")}` });
      expect(answer.status).not.toBe(429);
    }
    const refused = await flood
      .post("/api/v1/auth/handoff")
      .send({ token: `not-a-real-token-${"x".repeat(40)}` })
      .expect(429);
    expect(refused.body.code).toBe("TOO_MANY_REQUESTS");
  }, 60_000);
});
