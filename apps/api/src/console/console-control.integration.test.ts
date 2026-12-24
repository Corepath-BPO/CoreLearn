import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import {
  AuditPageSchema,
  ConsoleAuthStepSchema,
  ConsoleOrganisationPageSchema,
  ConsoleRoleSchema,
  ConsoleSessionSchema,
  RecoveryCodesSchema,
  StaffDetailSchema,
  StaffSecuritySchema,
  TwoFactorSetupSchema,
} from "@corelearn/contracts";
import { createOwnerClient, type PrismaClient } from "@corelearn/database";

import { MAIL_TRANSPORT, type MemoryTransport } from "../mail/transport.js";
import { createTestApp, newClientIp } from "../test/app-fixture.js";
import {
  CONSOLE_HOST,
  STAFF_PASSWORD,
  createTestStaff,
  currentCode,
  passwordStep,
  signInStaff,
  staffCookie,
} from "../test/staff-fixture.js";
import { totpCode, totpStep } from "./totp.js";

/**
 * The console's control foundation, against the real database: that a
 * password alone opens nothing, that a code works once and a recovery code
 * once, that sessions can be seen and ended, that a role of staff's own making
 * grants exactly what it lists, and that all of it is written down where it
 * can be found again. See docs/DECISIONS.md 259–261.
 */

const PREFIX = "control-test-";
const NEW_PASSWORD = "another long enough password";

let app: INestApplication;
let mail: MemoryTransport;
let owner: PrismaClient;

const email = (name: string) => `${PREFIX}${name}@example.test`;

const api = (userAgent = "ControlTest/1.0") => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  const prepare = (call: request.Test) =>
    call
      .set("X-Forwarded-For", ip)
      .set("Host", CONSOLE_HOST)
      .set("User-Agent", userAgent);
  return {
    get: (url: string) => prepare(agent.get(url)),
    post: (url: string) => prepare(agent.post(url)),
    patch: (url: string) => prepare(agent.patch(url)),
    put: (url: string) => prepare(agent.put(url)),
    delete: (url: string) => prepare(agent.delete(url)),
  };
};

const signIn = (name: string, password = STAFF_PASSWORD) =>
  signInStaff(app, owner, email(name), password);

const idOf = async (name: string) =>
  (
    await owner.staff.findUniqueOrThrow({
      where: { email: email(name) },
      select: { id: true },
    })
  ).id;

/** Lets the same person's next code be accepted inside the same thirty seconds. */
const forgetLastCode = (name: string) =>
  owner.staff.update({
    where: { email: email(name) },
    data: { totpLastStep: null, totpFailedCount: 0, totpLockedUntil: null },
  });

async function cleanUp(): Promise<void> {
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

  await createTestStaff(app, owner, { email: email("admin"), role: "SUPER_ADMIN" });
  await createTestStaff(app, owner, { email: email("manager"), role: "MANAGER" });
  await createTestStaff(app, owner, { email: email("viewer"), role: "VIEWER" });
});

afterAll(async () => {
  await cleanUp();
  await owner.$disconnect();
  await app?.close();
});

beforeEach(() => {
  mail.clear();
});

describe("a password alone", () => {
  it("opens nothing but the second step", async () => {
    const pending = await passwordStep(app, email("admin"));

    const state = await api()
      .get("/api/v1/console/auth/state")
      .set("Cookie", pending)
      .expect(200);
    expect(ConsoleAuthStepSchema.parse(state.body)).toEqual({ state: "CODE_REQUIRED" });

    for (const path of [
      "auth/me",
      "overview",
      "organisations",
      "signups",
      "staff",
      "roles",
      "audit",
      "audit/export",
      "pricing",
      "account/security",
    ]) {
      await api().get(`/api/v1/console/${path}`).set("Cookie", pending).expect(401);
    }
    // Somebody already set up has no secret to be shown again.
    await api()
      .get("/api/v1/console/auth/two-factor/setup")
      .set("Cookie", pending)
      .expect(422);
    await api()
      .post("/api/v1/console/account/sessions/sign-out-others")
      .set("Cookie", pending)
      .expect(401);
  });

  it("says where a browser has got to, signed out and signed in too", async () => {
    const none = await api().get("/api/v1/console/auth/state").expect(200);
    expect(none.body).toEqual({ state: "SIGNED_OUT" });

    const cookie = await signIn("admin");
    const done = await api()
      .get("/api/v1/console/auth/state")
      .set("Cookie", cookie)
      .expect(200);
    expect(done.body).toEqual({ state: "SIGNED_IN" });
  });
});

describe("the second step", () => {
  it("takes a code once, and not a second time", async () => {
    await forgetLastCode("manager");
    const first = await passwordStep(app, email("manager"));
    const code = currentCode();
    await api()
      .post("/api/v1/console/auth/two-factor/verify")
      .set("Cookie", first)
      .send({ code })
      .expect(204);
    await api().get("/api/v1/console/auth/me").set("Cookie", first).expect(200);

    // The same code, read over a shoulder, in another browser.
    const second = await passwordStep(app, email("manager"));
    const replay = await api()
      .post("/api/v1/console/auth/two-factor/verify")
      .set("Cookie", second)
      .send({ code })
      .expect(422);
    expect(replay.body.fieldErrors.code).toHaveLength(1);
    await api().get("/api/v1/console/auth/me").set("Cookie", second).expect(401);
  });

  it("locks after five wrong codes, and stays locked for a right one", async () => {
    await forgetLastCode("viewer");
    const pending = await passwordStep(app, email("viewer"));
    const verify = (code: string) =>
      api()
        .post("/api/v1/console/auth/two-factor/verify")
        .set("Cookie", pending)
        .send({ code });

    for (let attempt = 1; attempt <= 4; attempt += 1) {
      await verify("000000").expect(422);
    }
    const fifth = await verify("000000").expect(429);
    expect(fifth.body.message).toContain("15 minutes");
    await verify(currentCode()).expect(429);

    const row = await owner.staff.findUniqueOrThrow({
      where: { email: email("viewer") },
      select: { totpLockedUntil: true },
    });
    expect(row.totpLockedUntil?.getTime()).toBeGreaterThan(Date.now());

    const attempts = await owner.staffAuditEvent.findMany({
      where: { staffEmail: email("viewer"), action: { startsWith: "auth." } },
      select: { action: true },
      orderBy: { createdAt: "desc" },
      take: 5,
    });
    expect(attempts.map((event) => event.action)).toEqual([
      "auth.locked",
      "auth.wrong-code",
      "auth.wrong-code",
      "auth.wrong-code",
      "auth.wrong-code",
    ]);
  });
});

describe("setting two-factor up", () => {
  it("shows a secret, turns on with a code from it, and hands over recovery codes once", async () => {
    const address = email("newcomer");
    await createTestStaff(app, owner, {
      email: address,
      role: "VIEWER",
      twoFactor: false,
    });

    const signedIn = await api()
      .post("/api/v1/console/auth/sign-in")
      .send({ email: address, password: STAFF_PASSWORD })
      .expect(200);
    expect(signedIn.body).toEqual({ state: "SETUP_REQUIRED" });
    const cookie = staffCookie(signedIn.headers["set-cookie"]);

    const first = await api()
      .get("/api/v1/console/auth/two-factor/setup")
      .set("Cookie", cookie)
      .expect(200);
    const setup = TwoFactorSetupSchema.parse(first.body);
    expect(setup.secret).toMatch(/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/);
    expect(setup.otpauthUri).toContain("otpauth://totp/CoreLearn%20Console:");
    expect(setup.otpauthUri).toContain(encodeURIComponent(address));

    // Reloading the page shows the same secret, so a scan is not orphaned.
    const again = await api()
      .get("/api/v1/console/auth/two-factor/setup")
      .set("Cookie", cookie)
      .expect(200);
    expect(again.body).toEqual(first.body);

    // Kept encrypted: the secret itself is nowhere in the row.
    const secret = setup.secret.replaceAll(" ", "");
    const stored = await owner.staff.findUniqueOrThrow({
      where: { email: address },
      select: { totpPendingSecret: true, totpSecret: true, totpEnabledAt: true },
    });
    expect(stored.totpEnabledAt).toBeNull();
    expect(stored.totpSecret).toBeNull();
    expect(stored.totpPendingSecret).toMatch(/^v1\./);
    expect(stored.totpPendingSecret).not.toContain(secret);

    await api()
      .post("/api/v1/console/auth/two-factor/enable")
      .set("Cookie", cookie)
      .send({ code: "000000" })
      .expect(422);
    await api().get("/api/v1/console/auth/me").set("Cookie", cookie).expect(401);

    const enabled = await api()
      .post("/api/v1/console/auth/two-factor/enable")
      .set("Cookie", cookie)
      .send({ code: totpCode(secret, totpStep()) })
      .expect(200);
    const { recoveryCodes } = RecoveryCodesSchema.parse(enabled.body);
    expect(recoveryCodes).toHaveLength(8);
    expect(new Set(recoveryCodes).size).toBe(8);

    // Signed in, and it says so.
    const me = await api()
      .get("/api/v1/console/auth/me")
      .set("Cookie", cookie)
      .expect(200);
    expect(ConsoleSessionSchema.parse(me.body).staff.twoFactor).toBe(true);

    // Recovery codes are stored hashed, and one signs in exactly once.
    const hashes = await owner.staffRecoveryCode.findMany({
      where: { staff: { email: address } },
      select: { codeHash: true },
    });
    expect(hashes).toHaveLength(8);
    for (const row of hashes) expect(row.codeHash).toMatch(/^[0-9a-f]{64}$/);

    const code = recoveryCodes[0] ?? "";
    const withRecovery = await passwordStep(app, address);
    await api()
      .post("/api/v1/console/auth/two-factor/verify")
      .set("Cookie", withRecovery)
      .send({ code: code.toLowerCase() })
      .expect(204);
    const usedAgain = await passwordStep(app, address);
    await api()
      .post("/api/v1/console/auth/two-factor/verify")
      .set("Cookie", usedAgain)
      .send({ code })
      .expect(422);

    const security = await api()
      .get("/api/v1/console/account/security")
      .set("Cookie", withRecovery)
      .expect(200);
    expect(StaffSecuritySchema.parse(security.body).twoFactor.recoveryCodesLeft).toBe(7);
  });

  it("is not skipped by a password-reset link", async () => {
    await api()
      .post("/api/v1/console/auth/forgot-password")
      .send({ email: email("manager") })
      .expect(204);
    const token = /\/set-password\/([A-Za-z0-9_-]+)/.exec(
      mail.to(email("manager")).at(-1)?.text ?? "",
    )?.[1];
    if (!token) throw new Error("No reset link was emailed.");

    const set = await api()
      .post("/api/v1/console/auth/set-password")
      .send({ token, password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD })
      .expect(200);
    // The email proves one factor. The authenticator is still the other.
    expect(set.body).toEqual({ state: "CODE_REQUIRED" });
    const cookie = staffCookie(set.headers["set-cookie"]);
    await api().get("/api/v1/console/auth/me").set("Cookie", cookie).expect(401);

    // Put back, for the tests after this one.
    await signIn("manager", NEW_PASSWORD);
    const back = await signIn("manager", NEW_PASSWORD);
    await api()
      .post("/api/v1/console/account/password")
      .set("Cookie", back)
      .send({
        currentPassword: NEW_PASSWORD,
        password: STAFF_PASSWORD,
        confirmPassword: STAFF_PASSWORD,
      })
      .expect(204);
  });
});

describe("your own security", () => {
  it("lists where you are signed in, and ends the ones you choose", async () => {
    const here = await signIn("admin");
    const laptop = await signIn("admin");
    const phone = await signIn("admin");

    const read = async (cookie: string) =>
      StaffSecuritySchema.parse(
        (
          await api()
            .get("/api/v1/console/account/security")
            .set("Cookie", cookie)
            .expect(200)
        ).body,
      );

    const before = await read(here);
    expect(before.sessions.length).toBeGreaterThanOrEqual(3);
    expect(before.sessions.filter((session) => session.current)).toHaveLength(1);
    expect(before.twoFactor.enabledAt).not.toBeNull();
    expect(before.signIns[0]).toMatchObject({ action: "auth.signed-in" });
    expect(before.signIns[0]?.ip).toMatch(/^203\.0\.113\./);

    // One of the others, by its id.
    const other = before.sessions.find((session) => !session.current);
    if (!other) throw new Error("No other session listed.");
    await api()
      .delete(`/api/v1/console/account/sessions/${other.id}`)
      .set("Cookie", here)
      .expect(204);

    // Not the one in use: that is what Sign out is for.
    const current = before.sessions.find((session) => session.current);
    await api()
      .delete(`/api/v1/console/account/sessions/${current?.id ?? ""}`)
      .set("Cookie", here)
      .expect(422);

    await api()
      .post("/api/v1/console/account/sessions/sign-out-others")
      .set("Cookie", here)
      .expect(204);
    await api().get("/api/v1/console/auth/me").set("Cookie", laptop).expect(401);
    await api().get("/api/v1/console/auth/me").set("Cookie", phone).expect(401);
    await api().get("/api/v1/console/auth/me").set("Cookie", here).expect(200);
    expect((await read(here)).sessions).toHaveLength(1);
  });

  it("changes a password with the current one, and signs out everywhere else", async () => {
    const here = await signIn("viewer");
    const elsewhere = await signIn("viewer");

    const wrong = await api()
      .post("/api/v1/console/account/password")
      .set("Cookie", here)
      .send({
        currentPassword: "not the password at all",
        password: NEW_PASSWORD,
        confirmPassword: NEW_PASSWORD,
      })
      .expect(422);
    expect(wrong.body.fieldErrors.currentPassword).toHaveLength(1);

    await api()
      .post("/api/v1/console/account/password")
      .set("Cookie", here)
      .send({
        currentPassword: STAFF_PASSWORD,
        password: NEW_PASSWORD,
        confirmPassword: NEW_PASSWORD,
      })
      .expect(204);

    await api().get("/api/v1/console/auth/me").set("Cookie", elsewhere).expect(401);
    await api().get("/api/v1/console/auth/me").set("Cookie", here).expect(200);
    await api()
      .post("/api/v1/console/auth/sign-in")
      .send({ email: email("viewer"), password: STAFF_PASSWORD })
      .expect(401);

    await api()
      .post("/api/v1/console/account/password")
      .set("Cookie", here)
      .send({
        currentPassword: NEW_PASSWORD,
        password: STAFF_PASSWORD,
        confirmPassword: STAFF_PASSWORD,
      })
      .expect(204);
  });

  it("makes new recovery codes, and moves to a new phone, only for the password and a code", async () => {
    const cookie = await signIn("admin");

    const refused = await api()
      .post("/api/v1/console/account/two-factor/recovery-codes")
      .set("Cookie", cookie)
      .send({ password: "not the password at all", code: currentCode(1) })
      .expect(422);
    expect(refused.body.fieldErrors.password).toHaveLength(1);
    await api()
      .post("/api/v1/console/account/two-factor/recovery-codes")
      .set("Cookie", cookie)
      .send({ password: STAFF_PASSWORD, code: "000000" })
      .expect(422);

    await forgetLastCode("admin");
    const made = await api()
      .post("/api/v1/console/account/two-factor/recovery-codes")
      .set("Cookie", cookie)
      .send({ password: STAFF_PASSWORD, code: currentCode() })
      .expect(200);
    expect(RecoveryCodesSchema.parse(made.body).recoveryCodes).toHaveLength(8);

    // Moving to a new phone: this session goes back to setting up.
    await forgetLastCode("admin");
    await api()
      .post("/api/v1/console/account/two-factor/restart")
      .set("Cookie", cookie)
      .send({ password: STAFF_PASSWORD, code: currentCode() })
      .expect(204);
    const state = await api()
      .get("/api/v1/console/auth/state")
      .set("Cookie", cookie)
      .expect(200);
    expect(state.body).toEqual({ state: "SETUP_REQUIRED" });
    await api().get("/api/v1/console/auth/me").set("Cookie", cookie).expect(401);

    const setup = TwoFactorSetupSchema.parse(
      (
        await api()
          .get("/api/v1/console/auth/two-factor/setup")
          .set("Cookie", cookie)
          .expect(200)
      ).body,
    );
    const secret = setup.secret.replaceAll(" ", "");
    await api()
      .post("/api/v1/console/auth/two-factor/enable")
      .set("Cookie", cookie)
      .send({ code: totpCode(secret, totpStep()) })
      .expect(200);
    await api().get("/api/v1/console/auth/me").set("Cookie", cookie).expect(200);

    // The old phone's codes are no use now.
    await forgetLastCode("admin");
    const old = await passwordStep(app, email("admin"));
    await api()
      .post("/api/v1/console/auth/two-factor/verify")
      .set("Cookie", old)
      .send({ code: currentCode() })
      .expect(422);

    // Back to the fixture's authenticator, for the tests after this one.
    await owner.staff.delete({ where: { email: email("admin") } });
    await createTestStaff(app, owner, { email: email("admin"), role: "SUPER_ADMIN" });
  });

  it("emails you when your account is signed in to from a browser it has not used", async () => {
    await signIn("manager");
    mail.clear();

    // The fixture signs in without a User-Agent; this is somewhere new.
    await forgetLastCode("manager");
    const pending = staffCookie(
      (
        await api("NewBrowser/9.9")
          .post("/api/v1/console/auth/sign-in")
          .send({ email: email("manager"), password: STAFF_PASSWORD })
          .expect(200)
      ).headers["set-cookie"],
    );
    await api("NewBrowser/9.9")
      .post("/api/v1/console/auth/two-factor/verify")
      .set("Cookie", pending)
      .send({ code: currentCode() })
      .expect(204);

    const message = mail.to(email("manager")).at(-1);
    expect(message?.subject).toBe("New sign-in to your CoreLearn console account");
    expect(message?.text).toContain("NewBrowser/9.9");

    // The same browser again is not news.
    mail.clear();
    await forgetLastCode("manager");
    const again = staffCookie(
      (
        await api("NewBrowser/9.9")
          .post("/api/v1/console/auth/sign-in")
          .send({ email: email("manager"), password: STAFF_PASSWORD })
          .expect(200)
      ).headers["set-cookie"],
    );
    await api("NewBrowser/9.9")
      .post("/api/v1/console/auth/two-factor/verify")
      .set("Cookie", again)
      .send({ code: currentCode() })
      .expect(204);
    expect(mail.to(email("manager"))).toHaveLength(0);
  });
});

describe("roles of your own", () => {
  it("grant exactly what they list, and change what open sessions may do at once", async () => {
    const admin = await signIn("admin");

    const made = await api()
      .post("/api/v1/console/roles")
      .set("Cookie", admin)
      .send({
        name: `${PREFIX}Support`,
        description: "Helps customers; cannot approve or suspend.",
        permissions: ["organisation:view", "signup:view", "staff:view"],
      })
      .expect(201);
    const role = ConsoleRoleSchema.parse(made.body);
    expect(role).toMatchObject({ role: "CUSTOM", members: 0 });

    const helper = await createTestStaff(app, owner, {
      email: email("helper"),
      role: "VIEWER",
    });
    const moved = await api()
      .patch(`/api/v1/console/staff/${helper.id}`)
      .set("Cookie", admin)
      .send({ role: "CUSTOM", customRoleId: role.id })
      .expect(200);
    expect(moved.body).toMatchObject({ role: "CUSTOM", roleName: `${PREFIX}Support` });

    const cookie = await signIn("helper");
    const me = ConsoleSessionSchema.parse(
      (await api().get("/api/v1/console/auth/me").set("Cookie", cookie).expect(200)).body,
    );
    expect(me.permissions.sort()).toEqual(
      ["organisation:view", "signup:view", "staff:view"].sort(),
    );

    await api().get("/api/v1/console/organisations").set("Cookie", cookie).expect(200);
    await api().get("/api/v1/console/staff").set("Cookie", cookie).expect(200);
    await api().get("/api/v1/console/roles").set("Cookie", cookie).expect(200);
    await api().get("/api/v1/console/pricing").set("Cookie", cookie).expect(403);
    await api().get("/api/v1/console/audit").set("Cookie", cookie).expect(403);
    await api()
      .post("/api/v1/console/roles")
      .set("Cookie", cookie)
      .send({ name: `${PREFIX}Mine`, description: "", permissions: ["signup:view"] })
      .expect(403);

    // The role gains a permission: the session already open gains it too.
    await api()
      .put(`/api/v1/console/roles/${role.id ?? ""}`)
      .set("Cookie", admin)
      .send({
        name: `${PREFIX}Support`,
        description: "Helps customers.",
        permissions: ["organisation:view", "signup:view", "staff:view", "audit:view"],
      })
      .expect(200);
    await api().get("/api/v1/console/audit").set("Cookie", cookie).expect(200);
    await api().get("/api/v1/console/audit/export").set("Cookie", cookie).expect(403);

    // What changed is on record, in words.
    const record = await owner.staffAuditEvent.findFirstOrThrow({
      where: { action: "role.update", targetId: role.id },
      select: { summary: true },
    });
    expect(record.summary).toContain("added see the audit log");

    // A role with somebody in it cannot be deleted; an empty one can.
    const refused = await api()
      .delete(`/api/v1/console/roles/${role.id ?? ""}`)
      .set("Cookie", admin)
      .expect(422);
    expect(refused.body.message).toContain("Move them to another role first");

    await api()
      .patch(`/api/v1/console/staff/${helper.id}`)
      .set("Cookie", admin)
      .send({ role: "VIEWER" })
      .expect(200);
    await api().get("/api/v1/console/audit").set("Cookie", cookie).expect(403);
    await api()
      .delete(`/api/v1/console/roles/${role.id ?? ""}`)
      .set("Cookie", admin)
      .expect(204);
  });

  it("cannot be given the two permissions that would let a role rewrite itself", async () => {
    const admin = await signIn("admin");
    for (const permission of ["staff:manage", "role:manage"]) {
      const response = await api()
        .post("/api/v1/console/roles")
        .set("Cookie", admin)
        .send({
          name: `${PREFIX}Sneaky`,
          description: "",
          permissions: ["organisation:view", permission],
        })
        .expect(422);
      expect(Object.keys(response.body.fieldErrors)).toEqual(["permissions.1"]);
    }
    await api()
      .post("/api/v1/console/roles")
      .set("Cookie", admin)
      .send({ name: `${PREFIX}Empty`, description: "", permissions: [] })
      .expect(422);
    expect(
      await owner.staffCustomRole.count({ where: { name: { startsWith: PREFIX } } }),
    ).toBe(0);
  });

  it("are listed after the three built in, with how many people hold each", async () => {
    const admin = await signIn("admin");
    const listed = await api()
      .get("/api/v1/console/roles")
      .set("Cookie", admin)
      .expect(200);
    const roles = ConsoleRoleSchema.array().parse(listed.body);
    expect(roles.slice(0, 3).map((role) => role.role)).toEqual([
      "SUPER_ADMIN",
      "MANAGER",
      "VIEWER",
    ]);
    expect(roles[0]?.id).toBeNull();
    expect(roles[0]?.members).toBeGreaterThanOrEqual(1);
    expect(roles[0]?.permissions).toContain("role:manage");
    expect(roles[1]?.permissions).not.toContain("audit:export");

    // A role has to be whole: CUSTOM names which, and a built-in names none.
    const viewer = await idOf("viewer");
    await api()
      .patch(`/api/v1/console/staff/${viewer}`)
      .set("Cookie", admin)
      .send({ role: "CUSTOM" })
      .expect(422);
    await api()
      .patch(`/api/v1/console/staff/${viewer}`)
      .set("Cookie", admin)
      .send({ role: "CUSTOM", customRoleId: "no-such-role" })
      .expect(422);
  });
});

describe("one member of staff", () => {
  it("is shown to a super admin, who can reset their two-factor and sign them out", async () => {
    const admin = await signIn("admin");
    const manager = await signIn("manager");
    const managerId = await idOf("manager");

    // Sessions and sign-ins are theirs and a super admin's, nobody else's.
    await api()
      .get(`/api/v1/console/staff/${managerId}`)
      .set("Cookie", manager)
      .expect(403);

    const shown = await api()
      .get(`/api/v1/console/staff/${managerId}`)
      .set("Cookie", admin)
      .expect(200);
    const detail = StaffDetailSchema.parse(shown.body);
    expect(detail.staff).toMatchObject({ email: email("manager"), twoFactor: true });
    expect(detail.security.sessions.length).toBeGreaterThanOrEqual(1);
    expect(detail.security.sessions.every((session) => !session.current)).toBe(true);
    expect(detail.security.signIns[0]?.action).toBe("auth.signed-in");
    expect(detail.activity.every((event) => !event.action.startsWith("auth."))).toBe(
      true,
    );

    // One session, then all of them.
    const one = detail.security.sessions[0];
    await api()
      .delete(`/api/v1/console/staff/${managerId}/sessions/${one?.id ?? ""}`)
      .set("Cookie", admin)
      .expect(204);
    const second = await signIn("manager");
    await api()
      .post(`/api/v1/console/staff/${managerId}/sign-out`)
      .set("Cookie", admin)
      .expect(204);
    await api().get("/api/v1/console/auth/me").set("Cookie", second).expect(401);

    // A link, never a password.
    mail.clear();
    const link = await api()
      .post(`/api/v1/console/staff/${managerId}/password-link`)
      .set("Cookie", admin)
      .expect(200);
    expect(link.body).toEqual({ emailed: true });
    expect(mail.to(email("manager")).at(-1)?.subject).toBe(
      "Reset your CoreLearn console password",
    );

    // Lost phone: two-factor forgotten, signed out, set up again next time.
    const third = await signIn("manager");
    await api()
      .post(`/api/v1/console/staff/${managerId}/two-factor/reset`)
      .set("Cookie", admin)
      .expect(204);
    await api().get("/api/v1/console/auth/me").set("Cookie", third).expect(401);
    const next = await api()
      .post("/api/v1/console/auth/sign-in")
      .send({ email: email("manager"), password: STAFF_PASSWORD })
      .expect(200);
    expect(next.body).toEqual({ state: "SETUP_REQUIRED" });

    // Not your own, from here.
    await api()
      .post(`/api/v1/console/staff/${await idOf("admin")}/two-factor/reset`)
      .set("Cookie", admin)
      .expect(422);

    await owner.staff.delete({ where: { email: email("manager") } });
    await createTestStaff(app, owner, { email: email("manager"), role: "MANAGER" });
  });
});

describe("the audit log", () => {
  it("keeps who, as what, and from where, and finds it again", async () => {
    const admin = await signIn("admin");
    await api()
      .post("/api/v1/console/staff")
      .set("Cookie", admin)
      .send({
        email: email("audited"),
        firstName: "Audited",
        lastName: "Person",
        role: "VIEWER",
      })
      .expect(201);

    const found = await api()
      .get(`/api/v1/console/audit?search=${encodeURIComponent(email("audited"))}`)
      .set("Cookie", admin)
      .expect(200);
    const page = AuditPageSchema.parse(found.body);
    expect(page).toMatchObject({ total: 1, page: 1, pageSize: 25 });
    expect(page.items[0]).toMatchObject({
      action: "staff.invite",
      staffEmail: email("admin"),
      staffRole: "Super admin",
      userAgent: "ControlTest/1.0",
    });
    expect(page.items[0]?.ip).toMatch(/^203\.0\.113\./);

    // By what it is about, and by whom.
    const adminId = await idOf("admin");
    const security = AuditPageSchema.parse(
      (
        await api()
          .get(`/api/v1/console/audit?category=security&staffId=${adminId}&pageSize=100`)
          .set("Cookie", admin)
          .expect(200)
      ).body,
    );
    expect(security.total).toBeGreaterThan(0);
    for (const event of security.items) {
      expect(event.staffEmail).toBe(email("admin"));
      expect(event.action).toMatch(/^(auth|security|audit)\./);
    }

    const staffOnly = AuditPageSchema.parse(
      (
        await api()
          .get(`/api/v1/console/audit?category=staff&staffId=${adminId}`)
          .set("Cookie", admin)
          .expect(200)
      ).body,
    );
    for (const event of staffOnly.items) expect(event.action).toMatch(/^(staff|role)\./);
  });

  it("pages and sorts, without sharing or skipping a row between pages", async () => {
    const admin = await signIn("admin");
    const adminId = await idOf("admin");
    const read = async (query: string) =>
      AuditPageSchema.parse(
        (
          await api()
            .get(`/api/v1/console/audit?staffId=${adminId}&period=all&${query}`)
            .set("Cookie", admin)
            .expect(200)
        ).body,
      );

    const newest = await read("pageSize=25&page=1");
    const oldest = await read("pageSize=25&page=1&dir=asc");
    expect(newest.total).toBe(oldest.total);
    expect(newest.total).toBeGreaterThan(3);
    const times = newest.items.map((event) => Date.parse(event.createdAt));
    expect([...times].sort((a, b) => b - a)).toEqual(times);
    expect((oldest.items[0]?.createdAt ?? "") <= (newest.items[0]?.createdAt ?? "")).toBe(
      true,
    );

    // A page size that is not on offer is refused rather than obeyed.
    await api()
      .get("/api/v1/console/audit?pageSize=5000")
      .set("Cookie", admin)
      .expect(422);
    // Past the end is an empty page, not an error.
    const beyond = await read("pageSize=25&page=999");
    expect(beyond.items).toEqual([]);
  });

  it("exports to CSV for whoever may, and writes down that it did", async () => {
    const admin = await signIn("admin");
    const manager = await signIn("manager");

    // A manager reads the log and may not take a copy.
    await api().get("/api/v1/console/audit").set("Cookie", manager).expect(200);
    await api().get("/api/v1/console/audit/export").set("Cookie", manager).expect(403);

    // A summary a spreadsheet would run as a formula.
    await owner.staffAuditEvent.create({
      data: {
        staffEmail: email("admin"),
        action: "organisation.suspend",
        targetType: "organisation",
        targetId: "x",
        summary: '=HYPERLINK("http://evil.example","Suspended, by a formula")',
      },
    });

    const file = await api()
      .get(`/api/v1/console/audit/export?search=${encodeURIComponent(PREFIX)}&period=all`)
      .set("Cookie", admin)
      .expect(200);
    expect(file.headers["content-type"]).toContain("text/csv");
    expect(file.headers["content-disposition"]).toMatch(
      /^attachment; filename="corelearn-audit-log-\d{4}-\d{2}-\d{2}\.csv"$/,
    );
    const text = file.text.replace(/^\uFEFF/, "");
    const [header, ...rows] = text.trimEnd().split("\r\n");
    expect(header).toBe("When (UTC),Who,Role,What happened,Action,About,From");
    expect(rows.length).toBeGreaterThan(3);
    // Defused, and quoted because it holds commas and quotes.
    expect(text).toContain(
      `"'=HYPERLINK(""http://evil.example"",""Suspended, by a formula"")"`,
    );

    const recorded = await owner.staffAuditEvent.findFirstOrThrow({
      where: { action: "audit.export", staffEmail: email("admin") },
      orderBy: { createdAt: "desc" },
      select: { summary: true },
    });
    expect(recorded.summary).toMatch(/^Exported \d+ audit log entries$/);
  });

  it("writes down a wrong password for an account that exists, and not for one that does not", async () => {
    await api()
      .post("/api/v1/console/auth/sign-in")
      .send({ email: email("viewer"), password: "not the password at all" })
      .expect(401);
    await api()
      .post("/api/v1/console/auth/sign-in")
      .send({ email: email("nobody-at-all"), password: "not the password at all" })
      .expect(401);

    expect(
      await owner.staffAuditEvent.count({
        where: { staffEmail: email("viewer"), action: "auth.wrong-password" },
      }),
    ).toBeGreaterThanOrEqual(1);
    expect(
      await owner.staffAuditEvent.count({
        where: { staffEmail: email("nobody-at-all") },
      }),
    ).toBe(0);
  });
});

describe("the organisations list", () => {
  it("is paged and sorted by the server", async () => {
    const cookie = await signIn("viewer");
    const read = async (query: string) =>
      ConsoleOrganisationPageSchema.parse(
        (
          await api()
            .get(`/api/v1/console/organisations?${query}`)
            .set("Cookie", cookie)
            .expect(200)
        ).body,
      );

    const byName = await read("sort=name&dir=asc&pageSize=100");
    expect(byName.total).toBe(byName.items.length);
    const names = byName.items.map((row) => row.name);
    expect(
      [...names].sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" })),
    ).toEqual(names);

    const reversed = await read("sort=name&dir=desc&pageSize=100");
    expect(reversed.items.map((row) => row.id)).toEqual(
      byName.items.map((row) => row.id).reverse(),
    );

    await api()
      .get("/api/v1/console/organisations?sort=activeUsers")
      .set("Cookie", cookie)
      .expect(422);
  });

  it("exports what the filters match, and records it", async () => {
    const cookie = await signIn("viewer");
    const file = await api()
      .get("/api/v1/console/organisations/export?search=northwind")
      .set("Cookie", cookie)
      .expect(200);
    const [header, ...rows] = file.text
      .replace(/^\uFEFF/, "")
      .trimEnd()
      .split("\r\n");
    expect(header).toBe(
      "Organisation,Address,Status,Tags,Owner,Owner email,Active people,Courses,Last active (UTC),Created (UTC)",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain("http://northwind.localhost:3001,Active,");

    expect(
      await owner.staffAuditEvent.count({
        where: { staffEmail: email("viewer"), action: "organisation.export" },
      }),
    ).toBe(1);
  });
});
