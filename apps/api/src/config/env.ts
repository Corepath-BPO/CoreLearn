import { z } from "zod";

/**
 * The environment, validated once, at startup, before anything else runs.
 *
 * A misconfigured environment variable should be a refusal to start with a
 * message naming the variable — not a TypeError at three in the morning in
 * whichever request first happened to need it. Everything downstream reads
 * `Env`, which is a parsed object rather than `process.env`, so a typo in a
 * variable name is a compile error.
 */

const days = (fallback: number) =>
  z.coerce.number().int().positive().max(3650).default(fallback);

export const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),

  /**
   * The unprivileged role, not the owner.
   *
   * The API additionally checks this at runtime — a URL pointing at the owner
   * is syntactically identical and would disable tenant isolation silently.
   * See `assertNotPrivileged`.
   */
  APP_DATABASE_URL: z.string().min(1),

  /**
   * Exact origins, comma-separated. Never a wildcard: the API sends
   * credentials, and `Access-Control-Allow-Origin: *` is invalid with
   * credentials anyway — browsers reject it, which tends to be discovered
   * late and misdiagnosed as a cookie problem.
   */
  CORS_ORIGINS: z
    .string()
    .min(1)
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0),
    )
    .pipe(z.array(z.url()).min(1)),

  /**
   * At least 32 characters, because a short one is worse than none: it looks
   * like a secret in a config file and reviews as though the problem is
   * handled.
   */
  SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),

  SESSION_IDLE_TIMEOUT_DAYS: days(14),
  SESSION_ABSOLUTE_TIMEOUT_DAYS: days(90),

  /** Empty locally, where the site and the app share `localhost`. */
  SESSION_COOKIE_DOMAIN: z.string().default(""),

  /**
   * The domain tenant subdomains hang off: `acme.corelearn.app` resolves to
   * the tenant with slug `acme`.
   */
  APP_BASE_DOMAIN: z.string().min(1).default("corelearn.app"),

  /**
   * Which tenant a request with no usable subdomain belongs to — for a
   * single-tenant installation, and nothing else.
   *
   * Empty, the bare domain (and `localhost:3001`) belongs to no organisation:
   * it is the front door, where somebody signs in and is handed on to their
   * own organisation's address (DECISIONS 212). That is every installation
   * with more than one organisation, development included.
   *
   * Set, the bare domain *is* that organisation, with no front door — a
   * single-tenant installation is a real deployment shape, and forcing one
   * customer to invent a subdomain to use their own LMS would be silly. Set it
   * on a multi-tenant installation and everybody signing in on the bare domain
   * is signing in to that one organisation, whoever they are.
   */
  DEFAULT_TENANT_SLUG: z.string().default(""),

  /**
   * Where the app lives, for the links in emails.
   *
   * `{tenant}` is replaced with the organisation's slug, so production is
   * `https://{tenant}.corelearn.app` and an email to Northwind links to
   * Northwind's own address. Without the placeholder every tenant shares one
   * address — a single-tenant installation.
   *
   * Locally the default is the same shape, on `*.localhost`, which every
   * browser sends to this machine.
   */
  WEBAPP_URL: z
    .string()
    .min(1)
    .default("http://{tenant}.localhost:3001")
    .refine((value) => URL.canParse(value.replaceAll("{tenant}", "tenant")), {
      message: "WEBAPP_URL must be a URL, optionally containing {tenant}",
    }),

  /**
   * How email leaves the building. Resolved in `loadEnv` rather than given a
   * plain default, because the right default depends on NODE_ENV and the
   * wrong one is expensive in both directions: tests mailing real people, or
   * production quietly sending nothing. See docs/DECISIONS.md 180.
   *
   * - `graph` — Microsoft Graph, as MICROSOFT_MAILBOX. The only real one.
   * - `mailpit` — the local catcher in docker-compose. Development and CI.
   * - `memory` — kept in the process, for tests that assert on what was sent.
   */
  MAIL_TRANSPORT: z.enum(["graph", "mailpit", "memory"]).optional(),

  /** The catcher's HTTP API. Only read when MAIL_TRANSPORT is `mailpit`. */
  MAILPIT_URL: z.url().default("http://localhost:8025"),

  /** The sender Mailpit shows. Graph always sends as MICROSOFT_MAILBOX. */
  MAIL_FROM_ADDRESS: z.email().default("no-reply@corelearn.test"),

  /*
   * A Microsoft Entra app registration with the Mail.Send application
   * permission, and the mailbox it sends as. Required when MAIL_TRANSPORT is
   * `graph`, checked below. Mail.Send on its own lets the app send as *any*
   * mailbox in the organisation; an application access policy in Exchange
   * restricts it to this one, and should be in place before production.
   */
  MICROSOFT_TENANT_ID: z.string().default(""),
  MICROSOFT_CLIENT_ID: z.string().default(""),
  MICROSOFT_CLIENT_SECRET: z.string().default(""),
  MICROSOFT_MAILBOX: z.string().default(""),

  /**
   * Whether this process runs the job queue: sending email, and the daily
   * and weekly reminders. Off in tests, which drive deliveries directly so
   * that an assertion does not race a worker.
   */
  JOBS_ENABLED: z
    .enum(["true", "false"])
    .optional()
    .transform((value) => (value === undefined ? undefined : value === "true")),

  /**
   * When the reminders go out, as cron in JOBS_TIMEZONE. The organisation has
   * no time zone of its own yet, so this is the installation's: 08:00 daily
   * for due-soon, overdue and expiring certificates, 08:00 on Mondays for the
   * weekly summary.
   */
  REMINDERS_CRON: z.string().min(1).default("0 8 * * *"),
  WEEKLY_SUMMARY_CRON: z.string().min(1).default("0 8 * * 1"),
  JOBS_TIMEZONE: z.string().min(1).default("UTC"),

  /**
   * Where uploaded files go, resolved in `loadEnv` the way MAIL_TRANSPORT is.
   *
   * - `s3` — any S3-compatible store named by the STORAGE_* variables:
   *   Cloudflare R2 in production, or S3, or Backblaze B2.
   * - `local` — the S3Mock container in docker-compose. Development and CI.
   * - `memory` — kept in the process, for tests.
   *
   * See docs/DECISIONS.md 188.
   */
  STORAGE_DRIVER: z.enum(["s3", "local", "memory"]).optional(),

  /* Required when STORAGE_DRIVER is `s3`, checked below. */
  STORAGE_ENDPOINT: z.string().default(""),
  /** R2 wants `auto`; S3 wants the bucket's region. */
  STORAGE_REGION: z.string().min(1).default("auto"),
  STORAGE_BUCKET: z.string().default(""),
  STORAGE_ACCESS_KEY_ID: z.string().default(""),
  STORAGE_SECRET_ACCESS_KEY: z.string().default(""),

  /** The S3Mock container. Only read when STORAGE_DRIVER is `local`. */
  LOCAL_STORAGE_URL: z.url().default("http://localhost:9090"),
});

/** The environment after the defaults that depend on NODE_ENV are settled. */
export type Env = Omit<
  z.infer<typeof EnvSchema>,
  "MAIL_TRANSPORT" | "JOBS_ENABLED" | "STORAGE_DRIVER"
> & {
  MAIL_TRANSPORT: "graph" | "mailpit" | "memory";
  JOBS_ENABLED: boolean;
  STORAGE_DRIVER: "s3" | "local" | "memory";
};

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = EnvSchema.safeParse(source);

  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `  ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");

    throw new Error(
      `The API cannot start: its environment is not valid.\n\n${problems}\n\n` +
        "Copy .env.example to .env at the repo root, or set these in the " +
        "deployment environment.",
    );
  }

  const raw = parsed.data;

  if (raw.SESSION_IDLE_TIMEOUT_DAYS > raw.SESSION_ABSOLUTE_TIMEOUT_DAYS) {
    throw new Error(
      "SESSION_IDLE_TIMEOUT_DAYS is longer than SESSION_ABSOLUTE_TIMEOUT_DAYS, " +
        "which means the absolute ceiling would always expire a session first " +
        "and the idle timeout would never apply. One of them is not what you meant.",
    );
  }

  // Long enough is not the same as secret: the one in .env.example is 60
  // characters and public. Every session cookie is signed with it, so a
  // production that booted on it could be signed into by anyone who has read
  // the repository (DECISIONS 291).
  if (raw.NODE_ENV === "production" && raw.SESSION_SECRET.startsWith("dev-only")) {
    throw new Error(
      "SESSION_SECRET is the development secret from .env.example, which is " +
        "public. Production needs its own: generate one with " +
        "`openssl rand -base64 48` and set it in the deployment environment.",
    );
  }

  const env: Env = {
    ...raw,
    MAIL_TRANSPORT: mailTransportFor(raw),
    JOBS_ENABLED: raw.JOBS_ENABLED ?? raw.NODE_ENV !== "test",
    STORAGE_DRIVER: storageDriverFor(raw),
  };

  if (env.STORAGE_DRIVER === "s3") {
    const missing = (
      [
        "STORAGE_ENDPOINT",
        "STORAGE_BUCKET",
        "STORAGE_ACCESS_KEY_ID",
        "STORAGE_SECRET_ACCESS_KEY",
      ] as const
    ).filter((key) => env[key].trim().length === 0);

    if (missing.length > 0) {
      throw new Error(
        `STORAGE_DRIVER is s3, but ${missing.join(", ")} ${
          missing.length === 1 ? "is" : "are"
        } not set. An S3-compatible store needs its endpoint, bucket and keys.`,
      );
    }
  }

  if (env.MAIL_TRANSPORT === "graph") {
    const missing = (
      [
        "MICROSOFT_TENANT_ID",
        "MICROSOFT_CLIENT_ID",
        "MICROSOFT_CLIENT_SECRET",
        "MICROSOFT_MAILBOX",
      ] as const
    ).filter((key) => env[key].trim().length === 0);

    if (missing.length > 0) {
      throw new Error(
        `MAIL_TRANSPORT is graph, but ${missing.join(", ")} ${
          missing.length === 1 ? "is" : "are"
        } not set. Graph needs the app registration and the mailbox it sends as.`,
      );
    }
  }

  return env;
}

/**
 * Which store, when STORAGE_DRIVER does not say. The same reasoning as mail:
 * production has no default, because `local` there points at a container that
 * does not exist and `memory` loses every file on restart — and both would
 * look like they worked until somebody opened a submission the next day.
 */
function storageDriverFor(raw: z.infer<typeof EnvSchema>): "s3" | "local" | "memory" {
  if (raw.STORAGE_DRIVER) {
    if (raw.STORAGE_DRIVER !== "s3" && raw.NODE_ENV === "production") {
      throw new Error(
        `STORAGE_DRIVER is ${raw.STORAGE_DRIVER} in production, which would ` +
          "keep uploaded files somewhere that does not survive a restart.",
      );
    }
    return raw.STORAGE_DRIVER;
  }

  if (raw.NODE_ENV === "production") {
    throw new Error(
      "STORAGE_DRIVER is not set. In production it has to be chosen: s3, with " +
        "the STORAGE_* variables naming the bucket.",
    );
  }

  return raw.NODE_ENV === "test" ? "memory" : "local";
}

/**
 * Which transport, when MAIL_TRANSPORT does not say.
 *
 * Tests keep mail in memory; development sends it to Mailpit. Production has
 * no default at all, because both defaults would be wrong there — one sends
 * nothing and the other sends it to a container that does not exist — and
 * either would look like a working deployment until somebody waited for an
 * invitation that never came.
 */
function mailTransportFor(
  raw: z.infer<typeof EnvSchema>,
): "graph" | "mailpit" | "memory" {
  if (raw.MAIL_TRANSPORT) {
    if (raw.MAIL_TRANSPORT === "memory" && raw.NODE_ENV === "production") {
      throw new Error(
        "MAIL_TRANSPORT is memory in production, which would accept every email " +
          "and deliver none of them.",
      );
    }
    return raw.MAIL_TRANSPORT;
  }

  if (raw.NODE_ENV === "production") {
    throw new Error(
      "MAIL_TRANSPORT is not set. In production it has to be chosen: graph, " +
        "for Microsoft 365.",
    );
  }

  return raw.NODE_ENV === "test" ? "memory" : "mailpit";
}
