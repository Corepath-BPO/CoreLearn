import { type Server } from "node:http";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { hashPassword, type PrismaClient } from "@corelearn/database";

import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";
import { encryptSecret } from "../console/staff-crypto.js";
import { totpCode, totpStep } from "../console/totp.js";
import { newClientIp } from "./app-fixture.js";

/**
 * A member of CoreLearn's staff for a test to sign in to the console as.
 *
 * Signing in takes two steps now — the password, then a code from an
 * authenticator (DECISIONS 260) — so a test's staff are made with two-factor
 * already set up, under a secret the test knows, and `signInStaff` plays the
 * authenticator. The setting-up itself has tests of its own.
 */

export const CONSOLE_HOST = "console.localhost:3001";
export const STAFF_PASSWORD = "a long enough password";

/** What the "authenticator app" of every fixture member of staff holds. */
export const STAFF_TOTP_SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

/** Nest types its HTTP server as `any`; this is what it is. */
const serverOf = (app: INestApplication) => app.getHttpServer() as Server;

export function staffCookie(setCookie: string[] | string | undefined): string {
  const headers = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const found = headers.find((header) => header.startsWith("corelearn.staff="));
  if (!found) throw new Error(`No staff cookie in: ${JSON.stringify(headers)}`);
  return found.split(";")[0] ?? "";
}

/** The code the fixture's authenticator shows now, or `offset` steps from now. */
export function currentCode(offset = 0): string {
  return totpCode(STAFF_TOTP_SECRET, totpStep() + offset);
}

export async function createTestStaff(
  app: INestApplication,
  owner: PrismaClient,
  input: {
    email: string;
    firstName?: string;
    lastName?: string;
    role: "SUPER_ADMIN" | "MANAGER" | "VIEWER";
    /** False for somebody who has a password and has not set two-factor up. */
    twoFactor?: boolean;
  },
): Promise<{ id: string; email: string }> {
  const env = app.get<Env>(ENV);
  const twoFactor = input.twoFactor ?? true;
  return owner.staff.create({
    data: {
      email: input.email,
      firstName: input.firstName ?? "Test",
      lastName: input.lastName ?? input.role,
      passwordHash: await hashPassword(STAFF_PASSWORD),
      role: input.role,
      status: "ACTIVE",
      totpSecret: twoFactor ? encryptSecret(STAFF_TOTP_SECRET, env.SESSION_SECRET) : null,
      totpEnabledAt: twoFactor ? new Date() : null,
    },
    select: { id: true, email: true },
  });
}

/** The password step alone: a pending session's cookie. */
export async function passwordStep(
  app: INestApplication,
  email: string,
  password = STAFF_PASSWORD,
): Promise<string> {
  const response = await request(serverOf(app))
    .post("/api/v1/console/auth/sign-in")
    .set("X-Forwarded-For", newClientIp())
    .set("Host", CONSOLE_HOST)
    .send({ email, password })
    .expect(200);
  return staffCookie(response.headers["set-cookie"]);
}

/**
 * Signs a fixture member of staff in, both steps, and returns their cookie.
 *
 * A code works once (the API remembers the last step it accepted), and tests
 * sign the same person in many times inside one thirty-second step — so the
 * memory of the last step is cleared first, as time passing would clear it.
 */
export async function signInStaff(
  app: INestApplication,
  owner: PrismaClient,
  email: string,
  password = STAFF_PASSWORD,
): Promise<string> {
  await owner.staff.update({
    where: { email },
    data: { totpLastStep: null, totpFailedCount: 0, totpLockedUntil: null },
  });
  const cookie = await passwordStep(app, email, password);
  await request(serverOf(app))
    .post("/api/v1/console/auth/two-factor/verify")
    .set("X-Forwarded-For", newClientIp())
    .set("Host", CONSOLE_HOST)
    .set("Cookie", cookie)
    .send({ code: currentCode() })
    .expect(204);
  return cookie;
}
