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

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : [["list"]],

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
      use: { ...devices["Desktop Chrome"], baseURL: WEBAPP },
    },
    {
      name: "site",
      testMatch: /site\/.*\.spec\.ts/,
      use: { ...devices["Desktop Chrome"], baseURL: SITE },
    },
  ],

  webServer: [
    {
      command: "pnpm exec next dev",
      url: WEBAPP,
      cwd: "../apps/webapp",
      env: { PORT: WEBAPP_PORT },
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
