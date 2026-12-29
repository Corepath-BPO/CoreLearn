import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { type Server } from "node:http";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { AdminDashboardSchema, UserSchema } from "@corelearn/contracts";
import { createOwnerClient, type PrismaClient } from "@corelearn/database";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";
import { CONSOLE_HOST, createTestStaff, signInStaff } from "../test/staff-fixture.js";

/**
 * Changing a person's role, and who may change whose. DECISIONS 313.
 *
 * The rule under all of it is that the owner is always an active
 * administrator, whatever arrives at the same moment. The races are made to
 * happen rather than hoped for: the test holds the lock the requests take,
 * waits until Postgres says they are waiting for it, and then lets go.
 */

const OTHER_SLUG = "role-other-fixture";
const STAFF_EMAIL = "role-change@staff.example";

let app: INestApplication;
let fixture: LearningFixture;
/** Holds the lock, on a connection of its own. */
let holder: PrismaClient;
/** Everybody's cookie and id, by first name. Eve owns the organisation. */
let cookies: Record<"ada" | "bo" | "cleo" | "dev" | "eve", string>;
let ids: Record<"ada" | "bo" | "cleo" | "dev" | "eve", string>;

const api = (host?: string) => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer() as Server);
  const at = host ?? fixture.host;
  return {
    get: (url: string) => agent.get(url).set("X-Forwarded-For", ip).set("Host", at),
    post: (url: string) => agent.post(url).set("X-Forwarded-For", ip).set("Host", at),
    patch: (url: string) => agent.patch(url).set("X-Forwarded-For", ip).set("Host", at),
  };
};

const changeRole = (cookie: string, userId: string, role: string) =>
  api().patch(`/api/v1/users/${userId}/role`).set("Cookie", cookie).send({ role });

const handOver = (cookie: string, userId: string) =>
  api()
    .post("/api/v1/settings/organisation/owner")
    .set("Cookie", cookie)
    .send({ userId });

const set = (
  userId: string,
  data: { role?: "LEARNER" | "INSTRUCTOR" | "ADMIN"; status?: "ACTIVE" | "DEACTIVATED" },
) => fixture.owner.user.update({ where: { id: userId }, data, select: { id: true } });

const rowOf = (userId: string) =>
  fixture.owner.user.findUniqueOrThrow({
    where: { id: userId },
    select: { role: true, status: true },
  });

const ownerId = async () =>
  (
    await fixture.owner.tenant.findUniqueOrThrow({
      where: { id: fixture.tenantId },
      select: { ownerId: true },
    })
  ).ownerId;

/** Who changed whom, newest first. */
const recorded = () =>
  fixture.owner.activityEvent.findMany({
    where: { tenantId: fixture.tenantId, action: "ROLE_CHANGED" },
    orderBy: { createdAt: "desc" },
    select: { actorId: true, targetId: true, summary: true },
  });

/**
 * Starts the requests, in this order, while nobody can change who runs the
 * organisation, and lets them go once every one of them is waiting.
 */
async function whileWaiting<T>(start: (() => Promise<T>)[]): Promise<T[]> {
  const pending: Promise<T>[] = [];
  await holder.$transaction(
    async (tx) => {
      const [held] = await tx.$queryRaw<{ pid: number }[]>`
        SELECT pg_backend_pid() AS pid,
               pg_advisory_xact_lock(hashtext(${`administrators:${fixture.tenantId}`}))::text AS locked`;
      for (const [index, begin] of start.entries()) {
        pending.push(begin());
        // One at a time, so they queue in the order they were given.
        await expect
          .poll(
            async () => {
              const [row] = await fixture.owner.$queryRaw<{ waiting: number }[]>`
                SELECT count(*)::int AS waiting FROM pg_stat_activity
                WHERE ${held?.pid ?? 0} = ANY(pg_blocking_pids(pid))`;
              return row?.waiting;
            },
            { timeout: 10_000, interval: 25 },
          )
          .toBe(index + 1);
      }
    },
    { timeout: 30_000 },
  );
  return Promise.all(pending);
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  holder = createOwnerClient({ connectionString: process.env.DATABASE_URL ?? "" });

  const people = await fixture.owner.user.findMany({
    where: { tenantId: fixture.tenantId },
    select: { id: true, email: true },
  });
  ids = Object.fromEntries(
    people.map((person) => [person.email.split("@")[0], person.id]),
  ) as typeof ids;

  const signedIn = await Promise.all(
    Object.keys(ids).map(async (name) => {
      const response = await api()
        .post("/api/v1/auth/login")
        .send({ email: `${name}@fixture.example`, password: DEMO_PASSWORD })
        .expect(200);
      return [name, sessionCookie(response.headers["set-cookie"])] as const;
    }),
  );
  cookies = Object.fromEntries(signedIn) as typeof cookies;
});

/** Eve owns it, Cleo and Dev are instructors, Ada and Bo learners. */
async function putBack() {
  await fixture.owner.tenant.update({
    where: { id: fixture.tenantId },
    data: { ownerId: ids.eve },
  });
  await Promise.all([
    set(ids.eve, { role: "ADMIN", status: "ACTIVE" }),
    set(ids.cleo, { role: "INSTRUCTOR", status: "ACTIVE" }),
    set(ids.dev, { role: "INSTRUCTOR", status: "ACTIVE" }),
    set(ids.ada, { role: "LEARNER", status: "ACTIVE" }),
    set(ids.bo, { role: "LEARNER", status: "ACTIVE" }),
  ]);
}

beforeEach(async () => {
  await putBack();
  await fixture.owner.activityEvent.deleteMany({
    where: { tenantId: fixture.tenantId, action: "ROLE_CHANGED" },
  });
});

// Whatever a test did, it never left the organisation with nobody to run it.
afterEach(async () => {
  const owner = await ownerId();
  expect(await rowOf(owner ?? "")).toEqual({ role: "ADMIN", status: "ACTIVE" });
});

afterAll(async () => {
  await holder?.$disconnect();
  await fixture?.owner.tenant.deleteMany({ where: { slug: OTHER_SLUG } });
  await fixture?.owner.staff.deleteMany({ where: { email: STAFF_EMAIL } });
  await fixture?.cleanUp();
  await app?.close();
});

describe("changing somebody's role", () => {
  it("promotes an instructor to administrator, who can then be given ownership", async () => {
    await handOver(cookies.eve, ids.cleo).expect(422);

    const promoted = await changeRole(cookies.eve, ids.cleo, "ADMIN").expect(200);
    expect(UserSchema.parse(promoted.body)).toMatchObject({
      id: ids.cleo,
      role: "ADMIN",
    });

    await handOver(cookies.eve, ids.cleo).expect(200);
    expect(await ownerId()).toBe(ids.cleo);

    // And the new owner can now do what only an owner may, to the old one.
    await changeRole(cookies.cleo, ids.eve, "LEARNER").expect(200);
    await api().get("/api/v1/users").set("Cookie", cookies.eve).expect(403);
  });

  it("applies to the session they already have open, both ways", async () => {
    await api().get("/api/v1/users").set("Cookie", cookies.ada).expect(403);
    await changeRole(cookies.eve, ids.ada, "ADMIN").expect(200);
    await api().get("/api/v1/users").set("Cookie", cookies.ada).expect(200);

    await changeRole(cookies.eve, ids.ada, "LEARNER").expect(200);
    await api().get("/api/v1/users").set("Cookie", cookies.ada).expect(403);
    await changeRole(cookies.ada, ids.bo, "ADMIN").expect(403);
    // Still signed in, as a learner.
    const me = await api().get("/api/v1/auth/me").set("Cookie", cookies.ada).expect(200);
    expect(me.body).toMatchObject({ user: { role: "LEARNER" }, permissions: [] });
  });

  it("records who changed whom, from what and to what, in the administrators' feed", async () => {
    await changeRole(cookies.eve, ids.ada, "INSTRUCTOR").expect(200);
    expect(await recorded()).toEqual([
      {
        actorId: ids.eve,
        targetId: ids.ada,
        summary: "changed Ada Fixture from learner to instructor",
      },
    ]);

    const feedFor = async (cookie: string) =>
      AdminDashboardSchema.parse(
        (await api().get("/api/v1/reports/dashboard").set("Cookie", cookie).expect(200))
          .body,
      ).recentActivity.map((event) => event.action);
    expect(await feedFor(cookies.eve)).toContain("ROLE_CHANGED");
    expect(await feedFor(cookies.cleo)).not.toContain("ROLE_CHANGED");

    // Asking for the role they already have changes nothing and records nothing.
    await changeRole(cookies.eve, ids.ada, "INSTRUCTOR").expect(200);
    expect(await recorded()).toHaveLength(1);
  });

  it("holds for somebody invited, who has the new role when they accept", async () => {
    const email = "gil@fixture.example";
    await api()
      .post("/api/v1/users/invite")
      .set("Cookie", cookies.eve)
      .send({ emails: [email], role: "ADMIN", groupIds: [] })
      .expect(200);
    const gil = await fixture.owner.user.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, email },
      select: { id: true },
    });

    await changeRole(cookies.eve, gil.id, "LEARNER").expect(200);
    expect((await recorded())[0]?.summary).toBe(
      `changed ${email} from administrator to learner`,
    );

    const token = "a-token-only-this-test-knows";
    const password = "a long enough password";
    await fixture.owner.invite.updateMany({
      where: { tenantId: fixture.tenantId, email },
      data: { tokenHash: createHash("sha256").update(token).digest("hex") },
    });
    const accepted = await api().post("/api/v1/auth/invite/accept").send({
      token,
      firstName: "Gil",
      lastName: "New",
      password,
      confirmPassword: password,
    });
    expect(accepted.body).toMatchObject({ user: { role: "LEARNER" } });
  });
});

describe("what is refused", () => {
  it("anybody without the right to manage people", async () => {
    await changeRole(cookies.ada, ids.ada, "ADMIN").expect(403);
    await changeRole(cookies.cleo, ids.ada, "INSTRUCTOR").expect(403);
    await api()
      .patch(`/api/v1/users/${ids.ada}/role`)
      .send({ role: "ADMIN" })
      .expect(401);
    expect(await rowOf(ids.ada)).toMatchObject({ role: "LEARNER" });
  });

  it("your own role", async () => {
    const refused = await changeRole(cookies.eve, ids.eve, "LEARNER").expect(422);
    expect(refused.body.message).toContain("your own role");
  });

  it("the owner's, by any other administrator", async () => {
    await set(ids.cleo, { role: "ADMIN" });
    const refused = await changeRole(cookies.cleo, ids.eve, "INSTRUCTOR").expect(422);
    expect(refused.body.message).toContain("organisation's owner");
  });

  it("another administrator's, unless you are the owner", async () => {
    await Promise.all([
      set(ids.cleo, { role: "ADMIN" }),
      set(ids.dev, { role: "ADMIN" }),
    ]);
    const refused = await changeRole(cookies.cleo, ids.dev, "LEARNER").expect(422);
    expect(refused.body.message).toContain("Only the owner");
    expect(await rowOf(ids.dev)).toMatchObject({ role: "ADMIN" });
    expect(await recorded()).toEqual([]);

    await changeRole(cookies.eve, ids.dev, "LEARNER").expect(200);
  });

  it("a role an organisation cannot give, or that is not one", async () => {
    for (const role of ["SUPER_ADMIN", "OWNER", ""]) {
      await changeRole(cookies.eve, ids.ada, role).expect(422);
    }
    expect(await rowOf(ids.ada)).toMatchObject({ role: "LEARNER" });
  });

  it("somebody in another organisation, as if they were nobody", async () => {
    await fixture.owner.tenant.deleteMany({ where: { slug: OTHER_SLUG } });
    const ada = await fixture.owner.user.findUniqueOrThrow({ where: { id: ids.ada } });
    const { id: _id, tenantId: _tenant, ...person } = ada;
    const other = await fixture.owner.tenant.create({
      data: {
        name: "Elsewhere",
        slug: OTHER_SLUG,
        productName: null,
        logoUrl: null,
        markUrl: null,
        brandColor: "#7bc043",
        weeklyGoalMinutes: 5,
        gamificationEnabled: true,
        leaderboardsEnabled: true,
        selfEnrolmentEnabled: true,
        certificateExpiryRemindersDays: 30,
        users: { create: person },
      },
      select: { users: { select: { id: true } } },
    });
    const theirs = other.users[0]!.id;

    const refused = await changeRole(cookies.eve, theirs, "ADMIN").expect(404);
    const nobody = await changeRole(cookies.eve, "nobody", "ADMIN").expect(404);
    expect(refused.body).toEqual(nobody.body);
    expect(await rowOf(theirs)).toMatchObject({ role: "LEARNER" });
  });
});

describe("two changes at once", () => {
  it("cannot give ownership to somebody as they are made a learner", async () => {
    await set(ids.cleo, { role: "ADMIN" });
    const demotedFirst = await whileWaiting([
      async () => (await changeRole(cookies.eve, ids.cleo, "LEARNER")).status,
      async () => (await handOver(cookies.eve, ids.cleo)).status,
    ]);
    expect(demotedFirst).toEqual([200, 422]);
    expect(await ownerId()).toBe(ids.eve);

    await set(ids.cleo, { role: "ADMIN" });
    const givenFirst = await whileWaiting([
      async () => (await handOver(cookies.eve, ids.cleo)).status,
      async () => (await changeRole(cookies.eve, ids.cleo, "LEARNER")).status,
    ]);
    expect(givenFirst).toEqual([200, 422]);
    expect(await ownerId()).toBe(ids.cleo);
  });

  it("cannot give ownership to somebody as they are deactivated, here or by staff", async () => {
    await createTestStaff(app, fixture.owner, { email: STAFF_EMAIL, role: "MANAGER" });
    const staff = await signInStaff(app, fixture.owner, STAFF_EMAIL);

    for (const deactivate of [
      () => api().post(`/api/v1/users/${ids.cleo}/deactivate`).set("Cookie", cookies.eve),
      () =>
        api(CONSOLE_HOST)
          .post(`/api/v1/console/people/${ids.cleo}/deactivate`)
          .set("Cookie", staff)
          .send({ reason: "Left the company" }),
    ]) {
      await putBack();
      await set(ids.cleo, { role: "ADMIN" });
      const statuses = await whileWaiting([
        async () => (await handOver(cookies.eve, ids.cleo)).status,
        async () => (await deactivate()).status,
      ]);
      expect(statuses).toEqual([200, 422]);
      expect(await ownerId()).toBe(ids.cleo);
      expect(await rowOf(ids.cleo)).toEqual({ role: "ADMIN", status: "ACTIVE" });
    }
  });

  it("cannot have staff give ownership to somebody as they are made a learner", async () => {
    const staff = await signInStaff(app, fixture.owner, STAFF_EMAIL);
    await set(ids.cleo, { role: "ADMIN" });
    const statuses = await whileWaiting([
      async () => (await changeRole(cookies.eve, ids.cleo, "LEARNER")).status,
      async () =>
        (
          await api(CONSOLE_HOST)
            .post(`/api/v1/console/organisations/${fixture.tenantId}/owner`)
            .set("Cookie", staff)
            .send({ userId: ids.cleo, reason: "They asked" })
        ).status,
    ]);
    expect(statuses).toEqual([200, 422]);
    expect(await ownerId()).toBe(ids.eve);
  });

  it("ignores somebody who stopped being an administrator while they waited", async () => {
    await set(ids.cleo, { role: "ADMIN" });
    const statuses = await whileWaiting([
      async () => (await changeRole(cookies.eve, ids.cleo, "LEARNER")).status,
      async () => (await changeRole(cookies.cleo, ids.ada, "ADMIN")).status,
      async () =>
        (
          await api()
            .post(`/api/v1/users/${ids.bo}/deactivate`)
            .set("Cookie", cookies.cleo)
        ).status,
    ]);
    expect(statuses).toEqual([200, 403, 403]);
    expect(await rowOf(ids.ada)).toMatchObject({ role: "LEARNER" });
    expect(await rowOf(ids.bo)).toMatchObject({ status: "ACTIVE" });
  });
});

describe("an instructor's courses, once they are a learner", () => {
  const courseUrl = () => `/api/v1/courses/id/${fixture.courseId}`;
  const teachers = async () =>
    (
      await fixture.owner.courseInstructor.findMany({
        where: { courseId: fixture.courseId },
        select: { userId: true },
      })
    )
      .map((row) => row.userId)
      .sort();

  beforeEach(async () => {
    await fixture.owner.courseInstructor.deleteMany({
      where: { courseId: fixture.courseId },
    });
    await fixture.owner.courseInstructor.create({
      data: { courseId: fixture.courseId, userId: ids.dev, tenantId: fixture.tenantId },
    });
  });

  it("stay as they are, out of their reach, and are theirs again if they are", async () => {
    const edit = () =>
      api()
        .patch(courseUrl())
        .set("Cookie", cookies.dev)
        .send({ summary: "Changed by Dev." });
    const queue = () =>
      api().get("/api/v1/assignments/grading-queue").set("Cookie", cookies.dev);
    await edit().expect(200);
    await queue().expect(200);

    await changeRole(cookies.eve, ids.dev, "LEARNER").expect(200);
    expect(await teachers()).toEqual([ids.dev]);
    await edit().expect(403);
    await queue().expect(403);
    await api()
      .get(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", cookies.dev)
      .expect(403);

    await changeRole(cookies.eve, ids.dev, "INSTRUCTOR").expect(200);
    await edit().expect(200);
  });

  it("can be given another teacher, with the old one kept on or taken off", async () => {
    await changeRole(cookies.eve, ids.dev, "LEARNER").expect(200);
    const save = (instructorIds: string[]) =>
      api().patch(courseUrl()).set("Cookie", cookies.eve).send({ instructorIds });

    await save([ids.dev, ids.cleo]).expect(200);
    expect(await teachers()).toEqual([ids.dev, ids.cleo].sort());
    // A learner who was never on it still cannot be put on it.
    await save([ids.dev, ids.cleo, ids.ada]).expect(422);

    await save([ids.cleo]).expect(200);
    await save([ids.cleo, ids.dev]).expect(422);
    expect(await teachers()).toEqual([ids.cleo]);
  });
});
