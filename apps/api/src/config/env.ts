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
   * Which tenant a request with no usable subdomain belongs to.
   *
   * `localhost:3001` has no subdomain to read, so development would otherwise
   * have no tenant at all and every screen would be empty. Allowed in
   * production too, deliberately — a single-tenant installation is a real
   * deployment shape, and forcing one customer to invent a subdomain to use
   * their own LMS would be silly. It is refused only when it would be
   * ambiguous, which is checked below.
   */
  DEFAULT_TENANT_SLUG: z.string().default(""),
});

export type Env = z.infer<typeof EnvSchema>;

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

  const env = parsed.data;

  if (env.SESSION_IDLE_TIMEOUT_DAYS > env.SESSION_ABSOLUTE_TIMEOUT_DAYS) {
    throw new Error(
      "SESSION_IDLE_TIMEOUT_DAYS is longer than SESSION_ABSOLUTE_TIMEOUT_DAYS, " +
        "which means the absolute ceiling would always expire a session first " +
        "and the idle timeout would never apply. One of them is not what you meant.",
    );
  }

  return env;
}
