import { createHash } from "node:crypto";
import { type Request, type Response } from "express";
import { describe, expect, it, vi } from "vitest";

import { type NotifyService } from "../notify/notify.service.js";
import { type PrismaService } from "../prisma/prisma.service.js";
import { RequestContext } from "../tenancy/request-context.js";
import { AuthService } from "./auth.service.js";
import { type SessionService } from "./session.service.js";
import { FAILURES_ALLOWED, SignInFailures } from "./sign-in-failures.js";

/**
 * The per-address count at an organisation's own sign-in (DECISIONS 290),
 * without a database: the password check is replaced, because what is under
 * test is what happens around it. The rest is in the integration test.
 */

const email = "sam@example.test";
const wrong = { email, password: "not the password at all" };

function service(prisma: Partial<Record<string, unknown>> = {}) {
  const failures = new SignInFailures();
  const sessions = { revokeAllForUser: vi.fn(() => Promise.resolve()) };
  const auth = new AuthService(
    prisma as unknown as PrismaService,
    sessions as unknown as SessionService,
    new RequestContext(),
    {} as NotifyService,
    failures,
  );
  return { auth, failures };
}

const nothing = {} as Request & Response;

describe("wrong passwords sent together", () => {
  it("are refused past the tenth, however close together they arrive", async () => {
    const { auth } = service();
    // Each check takes a while, as argon2 does, so all of them are in flight
    // before the first is answered.
    const check = vi
      .spyOn(auth, "checkPassword")
      .mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve(null), 20)),
      );

    const answers = await Promise.allSettled(
      Array.from({ length: 50 }, () => auth.login(wrong, nothing, nothing)),
    );

    expect(check).toHaveBeenCalledTimes(FAILURES_ALLOWED);
    const statuses = answers.map((answer) =>
      answer.status === "rejected" ? (answer.reason as { status: number }).status : 200,
    );
    expect(statuses.filter((status) => status === 401)).toHaveLength(FAILURES_ALLOWED);
    expect(statuses.filter((status) => status === 429)).toHaveLength(
      50 - FAILURES_ALLOWED,
    );
  });
});

describe("a password reset", () => {
  it("ends a lockout on the address, as the refusal says it will", async () => {
    const token = "a-reset-token";
    const record = {
      id: "prt_1",
      userId: "usr_1",
      expiresAt: new Date(Date.now() + 60_000),
      usedAt: null,
    };
    const tx = {
      user: { update: vi.fn(() => Promise.resolve({ email: "Sam@Example.test" })) },
      passwordResetToken: { update: vi.fn(() => Promise.resolve(record)) },
    };
    const { auth, failures } = service({
      scoped: {
        passwordResetToken: {
          findUnique: vi.fn(({ where }: { where: { tokenHash: string } }) =>
            Promise.resolve(
              where.tokenHash === createHash("sha256").update(token).digest("hex")
                ? record
                : null,
            ),
          ),
        },
      },
      transaction: (work: (client: typeof tx) => Promise<unknown>) => work(tx),
    });
    for (let i = 0; i < FAILURES_ALLOWED; i += 1) failures.attempt(email, "203.0.113.7");
    expect(() => failures.attempt(email, "203.0.113.7")).toThrow(/reset your password/);

    await auth.resetPassword({
      token,
      password: "a-perfectly-long-password",
      confirmPassword: "a-perfectly-long-password",
    });

    expect(() => failures.attempt(email, "203.0.113.7")).not.toThrow();
  });
});
