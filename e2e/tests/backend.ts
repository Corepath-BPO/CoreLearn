import { exec } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { buildSeed } from "@corelearn/api-client";
import type { Page } from "@playwright/test";

const run = promisify(exec);

/**
 * Which backend the suite is running against.
 *
 * `E2E_TARGET=api` runs the same specs against the real API and a real
 * Postgres. Anything else — including nothing — runs them against
 * MockApiClient, which is the default because it needs no Docker, no
 * database, and finishes in a fraction of the time.
 *
 * Both matter. The mock run is what a developer gets from `pnpm e2e` on a
 * laptop and what CI can run on every push; the API run is the one that
 * proves the two implementations of ApiClient actually behave the same, which
 * is the whole bet the contracts-first design was making.
 */
export const target: "mock" | "api" = process.env.E2E_TARGET === "api" ? "api" : "mock";

/** Set by the seeder, and the same for every seeded account. */
export const DEMO_PASSWORD = process.env.SEED_PASSWORD ?? "CoreLearn!Demo2026";

export type Persona = "LEARNER" | "NEW_LEARNER" | "INSTRUCTOR" | "ADMIN";

/**
 * Which seeded person each persona signs in as.
 *
 * Read from `buildSeed()` rather than written down. The addresses come from
 * faker, so hard-coding them would work today and break silently the first
 * time the seed or the faker version moved — and the failure would look like
 * a broken sign-in rather than a stale fixture.
 */
function personaEmails(): Record<Persona, string> {
  const store = buildSeed();
  // Widened to plain strings: the seed ids are branded and the persona ids
  // this is looked up with are read back as plain strings.
  const byId = new Map<string, string>(store.users.map((user) => [user.id, user.email]));

  const emailFor = (userId: string): string => {
    const email = byId.get(userId);
    if (!email) {
      throw new Error(
        `The seed's persona ids and its users disagree: no user ${userId}. ` +
          "buildSeed() is the source of both, so this means it changed shape.",
      );
    }
    return email;
  };

  return {
    LEARNER: emailFor(store.personaUserIds.LEARNER),
    NEW_LEARNER: emailFor(store.personaUserIds.NEW_LEARNER),
    INSTRUCTOR: emailFor(store.personaUserIds.INSTRUCTOR),
    ADMIN: emailFor(store.personaUserIds.ADMIN),
  };
}

const emails = personaEmails();

/** For the one spec that signs in through the form rather than the API. */
export function personaEmail(persona: Persona): string {
  return emails[persona];
}

/**
 * Signs in for real, through the API.
 *
 * `page.request` shares the browser context's cookie jar, so the session
 * cookie the API sets here is carried by every navigation that follows —
 * which is the whole reason to log in this way rather than by driving the
 * form. Driving the form would be testing the form, and every spec would pay
 * for it.
 *
 * Through the webapp's `/api/v1`, at the address the specs run on — the
 * seed's organisation's own — exactly as the browser signs in: that is where
 * the cookie has to land, and the address is how the API knows which
 * organisation is meant. Straight to the API there would be no organisation,
 * since the bare localhost is the front door (DECISIONS 212).
 */
let clientCounter = 0;

export async function signInThroughApi(page: Page, persona: Persona): Promise<void> {
  /*
   * Each sign-in comes from its own apparent address.
   *
   * Login is limited to five attempts a minute per address, and every request
   * from a test arrives from 127.0.0.1 — so the sixth test in a run gets a
   * 429 and the failure lands on whichever test happened to be sixth.
   *
   * Turning the limit off for tests would hide the thing worth keeping. This
   * works because the API trusts one proxy hop, so it reads X-Forwarded-For —
   * which makes this a test of that setting too, and a misconfigured
   * `trust proxy` is how rate limiting dies quietly in production. Next's
   * rewrite passes the header on as it arrived.
   *
   * 203.0.113.0/24 is TEST-NET-3, reserved for documentation.
   */
  clientCounter += 1;
  const forwardedFor = `203.0.113.${String(clientCounter % 254)}`;

  // Relative, so against the project's baseURL.
  const response = await page.request.post("/api/v1/auth/login", {
    headers: { "X-Forwarded-For": forwardedFor },
    data: { email: emails[persona], password: DEMO_PASSWORD },
  });

  if (!response.ok()) {
    throw new Error(
      `Could not sign in as ${persona} (${emails[persona]}): ${String(response.status())} ` +
        `${await response.text()}. Is the database seeded? \`pnpm db:setup\`.`,
    );
  }
}

/**
 * Puts the database back to the seed.
 *
 * Three seconds a test, which is why the API run is serial — and why it is
 * opt-in rather than the default. The alternative is tests that pass alone
 * and fail in a suite because the one before them changed the organisation's
 * brand colour, which is exactly what the branding specs do.
 */
export async function reseed(): Promise<void> {
  await run("pnpm --filter @corelearn/database db:seed", {
    /*
     * The repo root, derived from this file. The leading slash a file: URL
     * puts in front of a Windows drive letter has to come off, or the path
     * resolves to nothing.
     */
    cwd: new URL("../..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"),
  });
}

/**
 * Deletes an organisation a test created, and everything in it.
 *
 * Re-seeding puts Northwind back and leaves every other organisation alone
 * (DECISIONS 192), so one made by the sign-up spec would otherwise be there
 * for every run after. Certificates first, past their one RESTRICT key, as
 * the seeder does.
 */
export async function deleteOrganisation(slug: string): Promise<void> {
  if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`Not a slug: ${slug}`);
  const dir = await mkdtemp(join(tmpdir(), "corelearn-e2e-"));
  const file = join(dir, "delete-organisation.sql");
  try {
    await writeFile(
      file,
      `DELETE FROM public.certificates WHERE tenant_id IN (SELECT id FROM public.tenants WHERE slug = '${slug}');\n` +
        `DELETE FROM public.tenants WHERE slug = '${slug}';\n`,
    );
    await run(
      `pnpm --filter @corelearn/database exec prisma db execute --file "${file}"`,
      {
        cwd: new URL("../..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"),
      },
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
