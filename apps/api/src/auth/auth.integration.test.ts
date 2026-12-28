import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { SessionSchema } from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  PEOPLE,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { NETWORK_FAILURES_ALLOWED } from "./sign-in-failures.js";

/**
 * Signing in, against a real database.
 *
 * The recurring assertion is about what the API declines to say. A sign-in
 * that fails must not reveal whether the account exists; a forgotten-password
 * request must not either. Those are easy to write correctly and easy to
 * break later by adding a helpful error message, which is what these are here
 * to catch.
 */

let app: INestApplication;
/**
 * A request from a client address nothing else is using, so the rate limiter
 * buckets each test separately. See newClientIp.
 */
const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    get: (url: string) => agent.get(url).set("X-Forwarded-For", ip),
    post: (url: string) => agent.post(url).set("X-Forwarded-For", ip),
  };
};

beforeAll(async () => {
  app = await createTestApp();
});

afterAll(async () => {
  await app?.close();
});

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);

  return sessionCookie(response.headers["set-cookie"]);
}

describe("signing in", () => {
  it("returns a session that satisfies the contract", async () => {
    const response = await api()
      .post("/api/v1/auth/login")
      .send({ email: PEOPLE.admin, password: DEMO_PASSWORD })
      .expect(200);

    // Parsed, not spot-checked. The client parses this same schema, so a
    // response that fails here is one the browser would reject.
    const session = SessionSchema.parse(response.body);

    expect(session.user.email).toBe(PEOPLE.admin);
    expect(session.user.role).toBe("ADMIN");
    expect(session.tenant.slug).toBe("northwind");
    expect(session.canViewAsLearner).toBe(true);
  });

  it("never sends the password hash", async () => {
    const response = await api()
      .post("/api/v1/auth/login")
      .send({ email: PEOPLE.admin, password: DEMO_PASSWORD })
      .expect(200);

    // The mapper cannot leak it — it never selects it — but this is the
    // assertion that would notice if somebody made the select convenient.
    expect(JSON.stringify(response.body)).not.toContain("argon2");
    expect(response.body.user).not.toHaveProperty("passwordHash");
  });

  it("sets an httpOnly, signed, SameSite=Lax cookie", async () => {
    const response = await api()
      .post("/api/v1/auth/login")
      .send({ email: PEOPLE.learner, password: DEMO_PASSWORD })
      .expect(200);

    const raw = response.headers["set-cookie"] as unknown as string[];
    const cookie = raw.find((header) => header.startsWith("corelearn.sid="))!;

    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("SameSite=Lax");
    // `s%3A` is cookie-parser's marker for a signed value. Without it the
    // signature is not being applied and a forged cookie costs a query.
    expect(cookie).toContain("corelearn.sid=s%3A");
  });

  it("answers the same way for a wrong password and an unknown address", async () => {
    const wrongPassword = await api()
      .post("/api/v1/auth/login")
      .send({ email: PEOPLE.admin, password: "definitely-not-the-password" })
      .expect(401);

    const unknownAddress = await api()
      .post("/api/v1/auth/login")
      .send({ email: "nobody@northwind.example", password: DEMO_PASSWORD })
      .expect(401);

    // Byte for byte. Any difference here is a way to find out who has an
    // account, which on a corporate LMS is a staff list.
    expect(wrongPassword.body).toEqual(unknownAddress.body);
    expect(wrongPassword.body.code).toBe("UNAUTHENTICATED");
  });

  it("refuses an address after ten wrong passwords, from however many places", async () => {
    // Each from its own IP, so the per-IP limit never comes into it.
    const email = "ten-tries@northwind.example";
    for (let i = 0; i < 10; i += 1) {
      await api()
        .post("/api/v1/auth/login")
        .send({ email, password: "guess" })
        .expect(401);
    }
    const refused = await api()
      .post("/api/v1/auth/login")
      .send({ email, password: "guess" })
      .expect(429);
    expect(refused.body.code).toBe("TOO_MANY_REQUESTS");

    // Somebody else's address is not affected.
    await api()
      .post("/api/v1/auth/login")
      .send({ email: "other-tries@northwind.example", password: "guess" })
      .expect(401);
  });

  it("refuses past the tenth when the tries are sent together", async () => {
    const email = "all-at-once@northwind.example";
    const answers = await Promise.all(
      Array.from({ length: 15 }, () =>
        api().post("/api/v1/auth/login").send({ email, password: "guess" }),
      ),
    );
    const statuses = answers.map((answer) => answer.status);
    expect(statuses.filter((status) => status === 401)).toHaveLength(10);
    expect(statuses.filter((status) => status === 429)).toHaveLength(5);
  });

  it("does not set a cookie when it fails", async () => {
    const response = await api()
      .post("/api/v1/auth/login")
      .send({ email: PEOPLE.admin, password: "wrong" })
      .expect(401);

    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("reports field errors in the shape the forms read", async () => {
    const response = await api()
      .post("/api/v1/auth/login")
      .send({ email: "not-an-email", password: "" })
      .expect(422);

    expect(response.body.code).toBe("VALIDATION_FAILED");
    expect(response.body.fieldErrors.email[0]).toContain("you@company.com");
    expect(response.body.fieldErrors.password).toBeDefined();
  });
});

describe("the session, once held", () => {
  it("identifies the person on /auth/me", async () => {
    const cookie = await signIn(PEOPLE.instructor);

    const response = await api().get("/api/v1/auth/me").set("Cookie", cookie).expect(200);

    const session = SessionSchema.parse(response.body);
    expect(session.user.email).toBe(PEOPLE.instructor);
    expect(session.permissions).toContain("course:edit");
    expect(session.permissions).not.toContain("settings:manage");
  });

  it("is refused without a cookie", async () => {
    await api().get("/api/v1/auth/me").expect(401);
  });

  it("is refused when the cookie is forged", async () => {
    await api()
      .get("/api/v1/auth/me")
      .set("Cookie", "corelearn.sid=s%3Amade-up-value.and-a-bad-signature")
      .expect(401);
  });

  it("stops working after signing out", async () => {
    const cookie = await signIn(PEOPLE.learner);

    await api().get("/api/v1/auth/me").set("Cookie", cookie).expect(200);
    await api().post("/api/v1/auth/logout").set("Cookie", cookie).expect(204);

    // The row is revoked, so the same cookie is now worthless — which is the
    // whole reason sessions are rows rather than self-describing tokens.
    await api().get("/api/v1/auth/me").set("Cookie", cookie).expect(401);
  });

  it("lets somebody sign out who is already signed out", async () => {
    await api().post("/api/v1/auth/logout").expect(204);
  });
});

describe("the password reset flow", () => {
  it("answers identically whether or not the address exists", async () => {
    const known = await api()
      .post("/api/v1/auth/forgot-password")
      .send({ email: PEOPLE.admin })
      .expect(204);

    const unknown = await api()
      .post("/api/v1/auth/forgot-password")
      .send({ email: "nobody-at-all@northwind.example" })
      .expect(204);

    expect(known.body).toEqual(unknown.body);
  });

  it("refuses a reset token that was never issued", async () => {
    const response = await api()
      .post("/api/v1/auth/reset-password")
      .send({
        token: "not-a-real-token",
        password: "a-perfectly-long-password",
        confirmPassword: "a-perfectly-long-password",
      })
      .expect(422);

    expect(response.body.code).toBe("NOT_ALLOWED");
  });

  it("rejects a password shorter than the contract allows", async () => {
    const response = await api()
      .post("/api/v1/auth/reset-password")
      .send({ token: "anything", password: "short", confirmPassword: "short" })
      .expect(422);

    expect(response.body.fieldErrors.password[0]).toContain("12 characters");
  });

  it("points a mismatch at the field the form highlights", async () => {
    const response = await api()
      .post("/api/v1/auth/reset-password")
      .send({
        token: "anything",
        password: "a-perfectly-long-password",
        confirmPassword: "a-different-long-password",
      })
      .expect(422);

    // The contract puts this error on confirmPassword rather than on the
    // object, so the form can highlight the second box rather than both.
    expect(response.body.fieldErrors.confirmPassword).toBeDefined();
  });
});

describe("invitations", () => {
  it("does not say whether an unknown token ever existed", async () => {
    const response = await api().get("/api/v1/auth/invite/not-a-real-token").expect(404);
    expect(response.body.code).toBe("NOT_FOUND");
  });
});

describe("the shape of the API itself", () => {
  it("answers health without a version or a tenant", async () => {
    // What an orchestrator probes. It must not need a hostname that belongs
    // to an organisation, and it must not move when the API is versioned.
    const response = await api().get("/health").expect(200);
    expect(response.body.status).toBe("ok");
  });

  it("answers readiness without a version or a tenant, once the database answers", async () => {
    // What the server's update waits for before calling a release healthy.
    const response = await api().get("/health/ready").expect(200);
    expect(response.body.status).toBe("ready");
  });

  it("answers an unknown path with JSON rather than an HTML error page", async () => {
    // A client that asked for JSON and parses the reply would otherwise fail
    // on a syntax error instead of reading a 404.
    const response = await api().get("/definitely-not-a-route").expect(404);
    expect(response.body.code).toBe("NOT_FOUND");
  });

  it("does not serve the API without its version", async () => {
    await api().get("/api/auth/me").expect(404);
  });
});

describe("the sign-in rate limit", () => {
  // TEST-NET-2, so these two never share a bucket with newClientIp's.
  const from = (ip: string) =>
    request(app.getHttpServer()).post("/api/v1/auth/login").set("X-Forwarded-For", ip);
  // A different address each time, so only the per-IP limit is being tested.
  let attempt = 0;
  const guess = () => ({
    email: `rate-${String((attempt += 1))}@northwind.example`,
    password: "guess",
  });

  it("gives each client address its own seventy-five wrong passwords, and refuses the next", async () => {
    for (let i = 0; i < NETWORK_FAILURES_ALLOWED; i += 1) {
      await from("198.51.100.10").send(guess()).expect(401);
    }
    const next = await from("198.51.100.10").send(guess()).expect(429);
    expect(next.body.code).toBe("TOO_MANY_REQUESTS");

    // Behind the same proxy, a different client is still let through. If
    // `trust proxy` were wrong, both would be the proxy, and this a 429.
    await from("198.51.100.11").send(guess()).expect(401);
  }, 60_000);
});
