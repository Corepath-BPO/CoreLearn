import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for both apps.
 *
 * One config with two projects rather than one per app: nearly every flow
 * worth testing crosses from the marketing site into the product, and two
 * runners would mean two servers, two reports and two chances for them to
 * disagree about which build they were testing.
 *
 * Chromium only. These cover flows, not rendering — the four designed states
 * of each screen are reviewed by eye, and adding two more engines would triple
 * the run for no extra information about whether enrolling somebody works.
 *
 * The ports default to the ones `pnpm dev` already uses, and
 * `reuseExistingServer` is on outside CI, so a developer with the app open
 * just runs the tests against it. That is not only convenience: `next dev`
 * refuses to start a second server from the same directory, so a config that
 * insisted on its own ports could not run while anybody had the app up.
 *
 * `WEB_PORT` and `WEBAPP_PORT` move them, for a machine where something else
 * has 3000 — Docker Desktop, in the case that prompted this. The servers are
 * started by calling `next dev` directly rather than the apps' `dev` scripts,
 * because those pin `--port` and a second `--port` on the command line loses
 * to the first.
 */

const SITE_PORT = process.env.WEB_PORT ?? "3000";
const WEBAPP_PORT = process.env.WEBAPP_PORT ?? "3001";

const SITE = `http://localhost:${SITE_PORT}`;
const WEBAPP = `http://localhost:${WEBAPP_PORT}`;
/*
 * Where the webapp's specs run: Northwind's own address, as each
 * organisation's people use theirs. Plain localhost is the front door, the
 * bare domain (DECISIONS 212), which the front-door spec visits by name; the
 * server is still waited for there, since it answers on every name.
 */
const NORTHWIND = `http://northwind.localhost:${WEBAPP_PORT}`;

/**
 * Which backend the same specs run against.
 *
 * `E2E_TARGET=api` points the app at the real API and runs everything against
 * a real Postgres. The default is the mock, because that is what a developer
 * gets from `pnpm e2e` with no Docker running, and what CI can afford on
 * every push.
 *
 * The app decides from NEXT_PUBLIC_API_URL, so this config sets it — and,
 * importantly, sets it to empty for the mock run. A developer with an
 * .env.local pointing at their API would otherwise get an API run when they
 * asked for a mock one, and the sign-in fixture would quietly do the wrong
 * thing.
 */
const againstApi = process.env.E2E_TARGET === "api";
const API_URL = process.env.E2E_API_URL ?? "http://localhost:4000/api/v1";
/** The mail catcher from docker-compose. Shared with the specs via tests/mailpit.ts. */
const MAILPIT_URL = process.env.MAILPIT_URL ?? "http://localhost:8025";

/**
 * The API, started the same way the two apps are.
 *
 * It used to be assumed already running, which is true for a developer with
 * `pnpm dev` up and false everywhere else — CI included, where it would have
 * meant a shell script racing a health check. Playwright already does exactly
 * that job for the Next servers, so the API joins them.
 *
 * `start` rather than `dev`: no watcher, and it runs the build that the rest of
 * the pipeline produced instead of a second compile of the same source.
 *
 * /health rather than a versioned route: it is outside the version prefix and
 * outside tenant resolution, and it deliberately does not touch the database —
 * so it answers as soon as the process is listening, which is what is being
 * waited for here.
 */
const apiServers = againstApi
  ? [
      {
        command: "pnpm --filter @corelearn/api start",
        url: new URL("/health", API_URL).toString(),
        // A developer pointing E2E_API_URL at an API they are already running
        // gets theirs; CI always starts its own.
        reuseExistingServer: !process.env.CI,
        timeout: 60_000,
        /*
         * Email goes to Mailpit, where the invitation spec reads it back, and
         * its links point at the webapp this run started — which is not
         * necessarily on 3001 when WEBAPP_PORT moved it.
         */
        env: {
          MAIL_TRANSPORT: "mailpit",
          MAILPIT_URL: MAILPIT_URL,
          // Each organisation's own subdomain, as in production: the sign-up
          // link has to land on the new one, and an invitation on Northwind's.
          WEBAPP_URL: `http://{tenant}.localhost:${WEBAPP_PORT}`,
          /*
           * Uploads go to docker-compose's S3Mock whatever .env says, so a
           * developer trying their real bucket out does not have the suite
           * writing fixtures into it.
           *
           * And no default organisation, whatever .env says, so the bare
           * localhost is the front door it is in production. The specs reach
           * the seed's organisation at its own address instead (NORTHWIND).
           * Empty rather than absent: dotenv fills in only what is unset.
           */
          STORAGE_DRIVER: "local",
          DEFAULT_TENANT_SLUG: "",
        },
        /*
         * Ignored, which is the default, and spelled out because the obvious
         * choice is wrong. The API logs every request as a line of JSON
         * carrying its full headers; piping that puts several megabytes of
         * noise around 44 tests and buries the assertion that failed.
         *
         * Nothing is lost. Playwright pipes stderr regardless, and the failure
         * that matters here — the API refusing to start on a bad environment,
         * or because the role it connected as turned out to hold BYPASSRLS —
         * is a thrown error, which goes there.
         */
        stdout: "ignore" as const,
      },
    ]
  : [];

export default defineConfig({
  testDir: "./tests",
  /*
   * Serial against the real API, parallel against the mock.
   *
   * Every test there puts the database back to the seed first, and nine
   * workers re-seeding one database at once is not a test run, it is a race.
   */
  fullyParallel: !againstApi,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: againstApi ? 1 : process.env.CI ? 1 : undefined,
  // The JSON report is for flaky-summary.mjs, which lists the tests that only
  // passed on a retry in the job summary. Outside the HTML report's folder,
  // which that reporter empties before it writes.
  reporter: process.env.CI
    ? [
        ["github"],
        ["html", { open: "never" }],
        ["json", { outputFile: "playwright-results.json" }],
      ]
    : [["list"]],

  /*
   * Generous, and about the dev server rather than about the app.
   *
   * These run against `next dev`, which compiles a route the first time
   * anybody asks for it. Nine workers asking for nine different routes at
   * once means most of them wait, and a `page.goto` that waits longer than
   * the default fails with a timeout that says nothing about the page. Two
   * full runs each lost one axe test that way, in different files, each
   * passing alone.
   *
   * A genuinely broken test still fails on its assertion long before this,
   * and CI runs one worker with retries.
   */
  // The API run adds a three-second re-seed to every test before it starts.
  timeout: againstApi ? 120_000 : 60_000,

  expect: {
    // The mock's "normal" latency band tops out at 600ms, and a cold Next
    // route in dev can take longer than that on its first hit.
    timeout: 10_000,
  },

  use: {
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },

  projects: [
    {
      name: "webapp",
      testMatch: /webapp\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: NORTHWIND },
    },
    {
      name: "site",
      testMatch: /site\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: SITE },
    },
  ],

  webServer: [
    // First, so the apps are not answering requests before the API they are
    // pointed at exists.
    ...apiServers,
    {
      command: "pnpm exec next dev",
      url: WEBAPP,
      cwd: "../apps/webapp",
      // Empty rather than absent for the mock run: see the note above.
      env: { PORT: WEBAPP_PORT, NEXT_PUBLIC_API_URL: againstApi ? API_URL : "" },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      command: "pnpm exec next dev",
      url: SITE,
      cwd: "../apps/web",
      env: { PORT: SITE_PORT },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
  ],
});
