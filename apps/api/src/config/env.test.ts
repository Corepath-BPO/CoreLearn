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

/** A bucket, which production also has to name; see the storage tests below. */
const BUCKET = {
  STORAGE_DRIVER: "s3",
  STORAGE_ENDPOINT: "https://account.r2.cloudflarestorage.com",
  STORAGE_BUCKET: "corelearn",
  STORAGE_ACCESS_KEY_ID: "key",
  STORAGE_SECRET_ACCESS_KEY: "secret",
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
    expect(() => loadEnv({ ...BASE, ...BUCKET, NODE_ENV: "production" })).toThrow(
      /MAIL_TRANSPORT is not set/,
    );
  });

  it("refuses an in-memory transport in production", () => {
    expect(() =>
      loadEnv({ ...BASE, ...BUCKET, NODE_ENV: "production", MAIL_TRANSPORT: "memory" }),
    ).toThrow(/deliver none of them/);
  });

  it("refuses Graph without everything Graph needs, and names what is missing", () => {
    expect(() =>
      loadEnv({
        ...BASE,
        ...BUCKET,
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
      ...BUCKET,
      ...GRAPH,
      NODE_ENV: "production",
      MAIL_TRANSPORT: "graph",
    });
    expect(env.MAIL_TRANSPORT).toBe("graph");
  });
});

describe("the session secret", () => {
  const DEV_SECRET = "dev-only-session-secret-replace-me-in-every-real-environment";

  it("refuses the development secret in production", () => {
    expect(() =>
      loadEnv({
        ...BASE,
        ...BUCKET,
        NODE_ENV: "production",
        MAIL_TRANSPORT: "mailpit",
        SESSION_SECRET: DEV_SECRET,
      }),
    ).toThrow(/development secret/);
  });

  it("accepts it everywhere else", () => {
    const env = loadEnv({ ...BASE, NODE_ENV: "development", SESSION_SECRET: DEV_SECRET });
    expect(env.SESSION_SECRET).toBe(DEV_SECRET);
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

describe("choosing where uploads are kept", () => {
  it("keeps them in memory under test, and in the local S3Mock in development", () => {
    expect(loadEnv({ ...BASE, NODE_ENV: "test" }).STORAGE_DRIVER).toBe("memory");
    expect(loadEnv({ ...BASE, NODE_ENV: "development" }).STORAGE_DRIVER).toBe("local");
  });

  it("does not write to the real bucket just because its keys are in .env", () => {
    const { STORAGE_DRIVER: _driver, ...keys } = BUCKET;
    expect(loadEnv({ ...BASE, ...keys, NODE_ENV: "development" }).STORAGE_DRIVER).toBe(
      "local",
    );
  });

  it("refuses to guess in production, or to keep files anywhere but a bucket", () => {
    expect(() =>
      loadEnv({ ...BASE, NODE_ENV: "production", MAIL_TRANSPORT: "mailpit" }),
    ).toThrow(/STORAGE_DRIVER is not set/);
    expect(() =>
      loadEnv({
        ...BASE,
        ...BUCKET,
        STORAGE_DRIVER: "memory",
        MAIL_TRANSPORT: "mailpit",
        NODE_ENV: "production",
      }),
    ).toThrow(/STORAGE_DRIVER/);
  });

  it("names what a bucket is missing", () => {
    expect(() =>
      loadEnv({ ...BASE, ...BUCKET, STORAGE_BUCKET: "", NODE_ENV: "development" }),
    ).toThrow(/STORAGE_BUCKET/);
  });
});
