import "reflect-metadata";

import { config } from "dotenv";
import { Test } from "@nestjs/testing";
import { type NestExpressApplication } from "@nestjs/platform-express";
import { type INestApplication } from "@nestjs/common";

import { AppModule } from "../app.module.js";
import { configureApp } from "../bootstrap.js";
import { ENV } from "../config/config.module.js";
import { type Env } from "../config/env.js";

config({ path: "../../.env" });

/**
 * A real application, against the real database.
 *
 * Nothing is mocked here on purpose. What these tests are checking — that a
 * tenant is resolved from a hostname, that a policy hides another tenant's
 * rows, that a signed cookie round-trips, that a guard refuses a learner — are
 * all properties of the wiring and of PostgreSQL. A test double would assert
 * that the double behaves, which nobody needs to know.
 *
 * It needs `docker compose up -d` and `pnpm db:setup`. Without them these fail
 * rather than skipping: a security test that passes because it did not run is
 * a green tick next to a claim nobody checked.
 */
export async function createTestApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({
    // The pino logger writes a line per request, which buries the assertion
    // that actually failed under a wall of JSON.
    logger: false,
  });

  return configureApp(app, app.get<Env>(ENV));
}

/** The password every seeded account shares. See prisma/seed.ts. */
export const DEMO_PASSWORD = "CoreLearn!Demo2026";

/**
 * The seeded personas, by the role each one is there to exercise.
 *
 * Addresses rather than ids, because signing in is what these tests do and an
 * address is what somebody signs in with.
 */
export const PEOPLE = {
  admin: "freeman.nader@northwind.example",
  instructor: "keenan.mann@northwind.example",
  learner: "gust.waters-hickle@northwind.example",
} as const;

/**
 * A client address nothing else is using.
 *
 * The rate limiter buckets on `req.ip`, and every supertest request otherwise
 * arrives from 127.0.0.1 — so a handful of sign-ins across unrelated tests
 * trips the five-a-minute limit on login and the failures land on whichever
 * test happened to run sixth.
 *
 * Turning the limiter off in tests would hide the thing worth keeping. This
 * instead gives each test its own apparent address, which works because the
 * app sets `trust proxy` and therefore reads X-Forwarded-For. That makes this
 * a test of that setting too — and a misconfigured `trust proxy` is precisely
 * how rate limiting dies quietly in production, with every request bucketed
 * as the load balancer.
 */
let clientCounter = 0;
export function newClientIp(): string {
  clientCounter += 1;
  // 203.0.113.0/24 is TEST-NET-3, reserved for documentation, so these can
  // never collide with a real address anybody cares about.
  return `203.0.113.${String(clientCounter % 254)}`;
}

/**
 * Pulls the session cookie out of a Set-Cookie header, for replaying on the
 * next request.
 *
 * supertest has no cookie jar, and building one would hide the thing worth
 * seeing: that a response actually set a cookie, and which one.
 */
export function sessionCookie(setCookie: string[] | string | undefined): string {
  const headers = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  const found = headers.find((header) => header.startsWith("corelearn.sid="));

  if (!found) {
    throw new Error(
      `No session cookie in the response. Set-Cookie was: ${JSON.stringify(headers)}`,
    );
  }

  // Just the name=value pair; the attributes are the browser's business.
  return found.split(";")[0] ?? "";
}
