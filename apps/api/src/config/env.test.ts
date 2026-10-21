import { describe, expect, it } from "vitest";

import { loadEnv } from "./env.js";

/**
 * The mail settings, which are where a misconfiguration costs most.
 *
 * Both wrong defaults look like a working deployment: one sends nothing, the
 * other sends to a container that is not there. So production has to say,
 * and saying "graph" has to come with everything Graph needs.
 */

const BASE = {
  APP_DATABASE_URL: "postgresql://corelearn_app:x@localhost:5432/corelearn",
  CORS_ORIGINS: "http://localhost:3001",
  SESSION_SECRET: "a-session-secret-that-is-at-least-thirty-two-characters",
};

const GRAPH = {
  MICROSOFT_TENANT_ID: "tenant",
  MICROSOFT_CLIENT_ID: "client",
  MICROSOFT_CLIENT_SECRET: "secret",
  MICROSOFT_MAILBOX: "no-reply@example.com",
};

describe("choosing how mail is sent", () => {
  it("keeps it in memory under test, and runs no jobs", () => {
    const env = loadEnv({ ...BASE, NODE_ENV: "test" });
    expect(env.MAIL_TRANSPORT).toBe("memory");
    expect(env.JOBS_ENABLED).toBe(false);
  });

  it("sends it to Mailpit in development, and runs the jobs", () => {
    const env = loadEnv({ ...BASE, NODE_ENV: "development" });
    expect(env.MAIL_TRANSPORT).toBe("mailpit");
    expect(env.JOBS_ENABLED).toBe(true);
  });

  it("does not send through Graph just because Graph is configured", () => {
    // The local .env carries the real app registration. That alone must not
    // start mailing the seed's fake addresses from a real mailbox.
    const env = loadEnv({ ...BASE, ...GRAPH, NODE_ENV: "development" });
    expect(env.MAIL_TRANSPORT).toBe("mailpit");
  });

  it("refuses to guess in production", () => {
    expect(() => loadEnv({ ...BASE, NODE_ENV: "production" })).toThrow(
      /MAIL_TRANSPORT is not set/,
    );
  });

  it("refuses an in-memory transport in production", () => {
    expect(() =>
      loadEnv({ ...BASE, NODE_ENV: "production", MAIL_TRANSPORT: "memory" }),
    ).toThrow(/deliver none of them/);
  });

  it("refuses Graph without everything Graph needs, and names what is missing", () => {
    expect(() =>
      loadEnv({
        ...BASE,
        ...GRAPH,
        MICROSOFT_CLIENT_SECRET: "",
        NODE_ENV: "production",
        MAIL_TRANSPORT: "graph",
      }),
    ).toThrow(/MICROSOFT_CLIENT_SECRET is not set/);
  });

  it("accepts Graph with it", () => {
    const env = loadEnv({
      ...BASE,
      ...GRAPH,
      NODE_ENV: "production",
      MAIL_TRANSPORT: "graph",
    });
    expect(env.MAIL_TRANSPORT).toBe("graph");
  });
});

describe("the app's address", () => {
  it("accepts a {tenant} placeholder", () => {
    const env = loadEnv({
      ...BASE,
      NODE_ENV: "test",
      WEBAPP_URL: "https://{tenant}.corelearn.app",
    });
    expect(env.WEBAPP_URL).toBe("https://{tenant}.corelearn.app");
  });

  it("refuses something that is not an address", () => {
    expect(() => loadEnv({ ...BASE, NODE_ENV: "test", WEBAPP_URL: "corelearn" })).toThrow(
      /WEBAPP_URL/,
    );
  });
});
