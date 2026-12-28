import { type Request } from "express";
import { describe, expect, it, vi } from "vitest";

import { type Env } from "../config/env.js";
import { type PrismaService } from "../prisma/prisma.service.js";
import { RequestContext, type TenantRef } from "../tenancy/request-context.js";
import { type AuthService } from "./auth.service.js";
import { FrontDoorService } from "./front-door.service.js";
import { FAILURES_ALLOWED, SignInFailures } from "./sign-in-failures.js";

/**
 * How much work a sign-in on the bare domain does, which is what its response
 * time is made of. Timing itself is too noisy to assert on, so this counts the
 * password checks: one per organisation the address is at, made up to a fixed
 * number with checks of nothing, so that how many organisations there were is
 * not in the time. The rest of the behaviour is in the integration test.
 */

const tenants = (count: number): TenantRef[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `tnt_${String(index)}`,
    slug: `org-${String(index)}`,
    name: `Organisation ${String(index)}`,
  }));

function frontDoor(
  memberships: TenantRef[],
  opens: (tenant: TenantRef) => boolean,
  failures = new SignInFailures(),
) {
  const context = new RequestContext();
  const auth = {
    checkPassword: vi.fn(() =>
      Promise.resolve(opens(context.tenant()) ? `usr_${context.tenantId()}` : null),
    ),
    checkNothing: vi.fn(() => Promise.resolve()),
    handOff: vi.fn(() => Promise.resolve("token")),
  };
  const prisma = { findMemberships: vi.fn(() => Promise.resolve(memberships)) };
  const env = { WEBAPP_URL: "https://{tenant}.corelearn.app" } as Env;

  const service = new FrontDoorService(
    prisma as unknown as PrismaService,
    context,
    auth as unknown as AuthService,
    failures,
    env,
  );
  return { service, auth, context };
}

const credentials = { email: "sam@example.test", password: "a long enough password" };
/** One office's connection, as `trust proxy` reports it. */
const office = { ip: "203.0.113.7" } as Request;

describe("the work a sign-in on the bare domain does", () => {
  it.each([
    [0, 0, 3],
    [1, 1, 2],
    [2, 2, 1],
    [3, 3, 0],
    [4, 4, 0],
  ])(
    "at %i organisations: %i real checks and %i of nothing",
    async (count, real, padding) => {
      const { service, auth } = frontDoor(tenants(count), () => false);

      await expect(service.signIn(credentials, office)).rejects.toMatchObject({
        status: 401,
      });

      expect(auth.checkPassword).toHaveBeenCalledTimes(real);
      expect(auth.checkNothing).toHaveBeenCalledTimes(padding);
    },
  );

  it("checks each password inside its own organisation", async () => {
    const seen: string[] = [];
    const memberships = tenants(2);
    const { service } = frontDoor(memberships, (tenant) => {
      seen.push(tenant.slug);
      return true;
    });

    await service.signIn(credentials, office);

    expect(seen).toEqual(["org-0", "org-1"]);
  });

  it("makes the handoff inside the organisation it is for", async () => {
    const { service, auth, context } = frontDoor(
      tenants(2),
      (tenant) => tenant.slug === "org-1",
    );
    let handedOffIn: string | null = null;
    auth.handOff.mockImplementation(() => {
      handedOffIn = context.tenant().slug;
      return Promise.resolve("token");
    });

    const answer = await service.signIn(credentials, office);

    expect(handedOffIn).toBe("org-1");

    expect(answer).toEqual({
      kind: "continue",
      organisation: {
        slug: "org-1",
        name: "Organisation 1",
        url: "https://org-1.corelearn.app",
      },
      token: "token",
    });
    expect(auth.handOff).toHaveBeenCalledWith("usr_tnt_1");
  });

  it("makes no handoff when the answer is a choice", async () => {
    const { service, auth } = frontDoor(tenants(3), () => true);

    const answer = await service.signIn(credentials, office);

    expect(answer.kind).toBe("choose");
    expect(auth.handOff).not.toHaveBeenCalled();
  });
});

describe("wrong passwords at the bare domain", () => {
  it("count against the address, and refuse it before any password is checked", async () => {
    const failures = new SignInFailures();
    const { service, auth } = frontDoor(tenants(1), () => false, failures);
    for (let i = 0; i < FAILURES_ALLOWED; i += 1) {
      await expect(service.signIn(credentials, office)).rejects.toMatchObject({
        status: 401,
      });
    }
    auth.checkPassword.mockClear();

    await expect(service.signIn(credentials, office)).rejects.toMatchObject({
      status: 429,
    });
    expect(auth.checkPassword).not.toHaveBeenCalled();
  });

  it("are refused past the tenth when sent together", async () => {
    const failures = new SignInFailures();
    const { service, auth } = frontDoor(tenants(1), () => false, failures);
    // Slow, as argon2 is, so every try is in flight before the first answers.
    auth.checkPassword.mockImplementation(
      () => new Promise((resolve) => setTimeout(() => resolve(null), 20)),
    );

    const answers = await Promise.allSettled(
      Array.from({ length: 50 }, () => service.signIn(credentials, office)),
    );

    expect(auth.checkPassword).toHaveBeenCalledTimes(FAILURES_ALLOWED);
    const refused = answers.filter(
      (answer) =>
        answer.status === "rejected" &&
        (answer.reason as { status: number }).status === 429,
    );
    expect(refused).toHaveLength(50 - FAILURES_ALLOWED);
  });
});
