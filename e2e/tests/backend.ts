import { exec } from "node:child_process";
import { createHmac } from "node:crypto";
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
 * Changes lessons of the seed's in place, until the next re-seed: for a spec
 * that needs a video short enough to be played to its end.
 */
export async function rewriteLessons(
  units: readonly { id: string; title: string; type: string; content: unknown }[],
): Promise<void> {
  const text = (value: string) => `'${value.replaceAll("'", "''")}'`;
  await sql(
    units
      .map(
        (unit) =>
          `UPDATE public.units SET title = ${text(unit.title)}, type = ${text(unit.type)}, ` +
          `content = ${text(JSON.stringify(unit.content))}::jsonb, ` +
          `completion_criteria = '{"kind":"REACHED_END"}'::jsonb WHERE id = ${text(unit.id)};\n`,
      )
      .join(""),
  );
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
  await sql(
    `DELETE FROM public.certificates WHERE tenant_id IN (SELECT id FROM public.tenants WHERE slug = '${slug}');\n` +
      `DELETE FROM public.tenants WHERE slug = '${slug}';\n`,
  );
}

/** Runs SQL as the database's owner, the way the seeder connects. */
async function sql(statements: string): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), "corelearn-e2e-"));
  const file = join(dir, "statements.sql");
  try {
    await writeFile(file, statements);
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

/**
 * A member of CoreLearn's staff for the suite to sign in to the console as.
 *
 * Since sign-ups wait for approval (DECISIONS 230), a spec that needs a second
 * organisation needs somebody to approve it. The seeder makes no staff — they
 * belong to no organisation, and it seeds one — so the spec makes its own and
 * removes it afterwards.
 *
 * The hash is of `E2E_STAFF.password`, made once with the API's own argon2
 * settings. It opens nothing but a test database's console.
 */
export const E2E_STAFF = {
  email: "e2e-staff@corelearn.test",
  password: "CoreLearn!E2E-staff-2026",
} as const;

const E2E_STAFF_HASH =
  "$argon2id$v=19$m=19456,p=1,t=2$wVkuZVeOye2qxmozEOxdUg$YB4p2jBW76vpYGkylaA/dpYMGln+jjCAZ5Ciot6BLmE";

export async function createStaff(): Promise<void> {
  await sql(
    `INSERT INTO public.staff (id, email, first_name, last_name, password_hash, role, status, updated_at)\n` +
      `VALUES ('e2e-staff', '${E2E_STAFF.email}', 'E2E', 'Staff', '${E2E_STAFF_HASH}', 'MANAGER', 'ACTIVE', now())\n` +
      // Back to somebody who has never set two-factor up, whatever a run left.
      `ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'MANAGER', status = 'ACTIVE',\n` +
      `  custom_role_id = NULL, totp_secret = NULL, totp_pending_secret = NULL, totp_enabled_at = NULL,\n` +
      `  totp_last_step = NULL, totp_failed_count = 0, totp_locked_until = NULL;\n`,
  );
}

/**
 * The code an authenticator app would show for a secret, now: RFC 6238,
 * HMAC-SHA1, six digits, thirty seconds. The suite plays the app, because
 * signing in to the console needs one (DECISIONS 260); the API's own copy of
 * this arithmetic is checked against the RFC's vectors in its tests.
 */
function authenticatorCode(base32Secret: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of base32Secret.toUpperCase().replace(/\s/g, "")) {
    value = (value << 5) | alphabet.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const digest = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  const offset = (digest.at(-1) ?? 0) & 0x0f;
  return String((digest.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/**
 * Signs the suite's member of staff in to the console, from its sign-in page.
 *
 * Both steps, and the first-time one at that: `createStaff` makes somebody
 * with a password and no authenticator, so every run sets two-factor up as a
 * new member of staff does — reads the key the page shows, answers with the
 * code for it, and saves the recovery codes.
 */
export async function signInToConsole(page: Page): Promise<void> {
  await page.getByLabel("Email").fill(E2E_STAFF.email);
  await page.getByLabel("Password").fill(E2E_STAFF.password);
  await page.getByRole("button", { name: "Continue" }).click();

  await page
    .getByRole("heading", { name: "Set up two-factor sign-in" })
    .waitFor({ state: "visible" });
  const secret = await page.locator("code").innerText();
  await page
    .getByLabel("2. Type the code your app shows")
    .fill(authenticatorCode(secret));
  await page.getByRole("button", { name: "Turn on two-factor" }).click();

  await page.getByLabel("I have saved these codes").check();
  await page.getByRole("button", { name: "Continue to the console" }).click();
}

/** Removes the suite's member of staff, and the sign-up requests a run left. */
export async function deleteStaff(): Promise<void> {
  await sql(
    `DELETE FROM public.signup_requests WHERE slug LIKE 'e2e-%';\n` +
      `DELETE FROM public.staff WHERE email = '${E2E_STAFF.email}';\n`,
  );
}

/**
 * Sets the website's prices (DECISIONS 258), and forgets who changed them
 * last: the record's lines by the suite's member of staff go too, so a run
 * starts from known numbers and leaves the database as it found it.
 */
export async function setWebsitePricing(
  teamPriceCents: number,
  freeUpTo: number,
): Promise<void> {
  if (!Number.isInteger(teamPriceCents) || !Number.isInteger(freeUpTo)) {
    throw new Error("Prices are whole cents and whole people.");
  }
  await sql(
    `UPDATE public.website_pricing SET team_price_cents = ${String(teamPriceCents)}, ` +
      `free_up_to = ${String(freeUpTo)}, updated_at = now() WHERE id = 'website';\n` +
      `DELETE FROM public.staff_audit_events WHERE target_type = 'pricing' AND staff_email = '${E2E_STAFF.email}';\n`,
  );
}

/**
 * Approves the sign-up for `organisationName` in the console, as staff would.
 *
 * Through the console's own pages rather than its API, so the one journey
 * every new customer depends on — somebody at CoreLearn pressing Approve — is
 * exercised by a browser. Leaves the page on the console, signed out.
 */
export async function approveSignup(
  page: Page,
  webappOrigin: string,
  organisationName: string,
): Promise<void> {
  const consoleUrl = (path: string) => {
    const url = new URL(path, webappOrigin);
    url.hostname = "console.localhost";
    return url.toString();
  };

  await page.goto(consoleUrl("/signups"));
  // Nobody is signed in to the console yet, so that was its sign-in page.
  await signInToConsole(page);

  const request = page.getByRole("listitem").filter({ hasText: organisationName });
  await request.getByRole("button", { name: "Approve" }).click();
  await page
    .getByText(`${organisationName} is created`, { exact: false })
    .waitFor({ state: "visible" });

  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL(/\/login$/);
}
