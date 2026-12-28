import {
  expect,
  expectNoAxeViolations,
  freshData,
  signInAs,
  chooseTheme,
  test,
  type Persona,
} from "../fixtures";
import { target } from "../backend";

/**
 * An axe pass over one screen of each shape.
 *
 * Not every route: the shells and components are shared, so a violation in the
 * sidebar or in a data table would show up on any screen that uses them, and a
 * list of forty near-identical failures is a list nobody reads. These are the
 * distinct layouts — home, a list, a detail, the player, a builder, a form.
 */

const SCREENS: { path: string; as: Persona; name: string }[] = [
  { name: "learner home", path: "/", as: "LEARNER" },
  { name: "my learning", path: "/learning", as: "LEARNER" },
  { name: "the catalogue", path: "/courses", as: "LEARNER" },
  {
    name: "a course page",
    path: "/courses/workplace-safety-essentials",
    as: "LEARNER",
  },
  {
    name: "the player",
    path: "/learn/workplace-safety-essentials/unt_workplace-safety-essentials_1_1",
    as: "LEARNER",
  },
  { name: "the leaderboard", path: "/leaderboard", as: "LEARNER" },
  { name: "settings", path: "/settings", as: "LEARNER" },
  { name: "the admin dashboard", path: "/admin", as: "ADMIN" },
  { name: "the course list", path: "/admin/courses", as: "ADMIN" },
  {
    name: "the course builder",
    path: "/admin/courses/crs_workplace-safety-essentials",
    as: "ADMIN",
  },
  {
    name: "the outline planner",
    path: "/admin/courses/crs_workplace-safety-essentials?view=outline",
    as: "ADMIN",
  },
  {
    name: "a lesson's parts in the builder",
    path: "/admin/courses/crs_workplace-safety-essentials?lesson=unt_workplace-safety-essentials_1_1",
    as: "ADMIN",
  },
  { name: "the people table", path: "/admin/users", as: "ADMIN" },
  { name: "the grading queue", path: "/admin/grading", as: "ADMIN" },
  { name: "reports", path: "/admin/reports", as: "ADMIN" },
  { name: "organisation settings", path: "/admin/settings", as: "ADMIN" },
];

for (const screen of SCREENS) {
  test(`${screen.name} has no axe violations`, async ({ page }) => {
    await freshData(page);
    await signInAs(page, screen.as);
    await page.goto(screen.path);

    // Wait for the data rather than the skeleton: an aria-busy region is
    // allowed to be incomplete, and scanning one proves nothing.
    await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

    await expectNoAxeViolations(page);
  });
}

/**
 * The screens somebody sees before they are anybody: signing in, signing up,
 * a forgotten or reset password, an invitation, a certificate being checked,
 * and the staff console's own front door. They are the first impression for
 * every person and the only screens a stranger ever sees, and nobody is signed
 * in to any of them here.
 *
 * Each at the address it is served from: an organisation's for its own sign-in
 * and links, the front door for sign-up, and the console's. The links in an
 * email carry a token; a made-up one renders the page as it is for an expired
 * link, which is a screen people really land on, and the same against the mock
 * and the real API.
 */
type Address = "organisation" | "front door" | "console";

const SIGNED_OUT: { path: string; at: Address; name: string }[] = [
  { name: "sign in", path: "/login", at: "organisation" },
  { name: "forgotten password", path: "/forgot-password", at: "organisation" },
  {
    name: "reset password",
    path: "/reset-password?token=made-up-reset-token",
    at: "organisation",
  },
  {
    name: "accept an invitation",
    path: "/invite/made-up-invite-token",
    at: "organisation",
  },
  { name: "certificate verification", path: "/verify/NW-1234-5678", at: "organisation" },
  { name: "an unknown certificate", path: "/verify/NW-0000-0000", at: "organisation" },
  { name: "sign up", path: "/signup", at: "front door" },
  { name: "the console's sign in", path: "/login", at: "console" },
  { name: "the console's forgotten password", path: "/forgot-password", at: "console" },
  {
    name: "the console's set password",
    path: "/set-password/made-up-staff-token",
    at: "console",
  },
];

function addressOf(at: Address, path: string): string {
  const url = new URL(path, test.info().project.use.baseURL);
  // The organisation's is the project's own, northwind.localhost.
  if (at === "front door") url.hostname = "localhost";
  if (at === "console") url.hostname = "console.localhost";
  return url.toString();
}

for (const screen of SIGNED_OUT) {
  test(`${screen.name}, signed out, has no axe violations`, async ({ page }) => {
    // On the mock the console is a page saying it needs the real API; its
    // forms are scanned in the real-API run.
    test.skip(
      screen.at === "console" && target !== "api",
      "The console needs the real API.",
    );

    await page.goto(addressOf(screen.at, screen.path));

    // Rendered, not a blank page or an error passing for one.
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

    await expectNoAxeViolations(page);
  });
}

/**
 * The dark palette, on one screen of each shape that has its own colours.
 *
 * Not all fourteen again: the contrast pairs are proved token by token in
 * theme.test.ts, and what a browser adds is whether the tokens reached the
 * elements. These four are the ones with something of their own to get
 * wrong — brand fills, status colours, a chart, and a data table.
 */
const DARK_SCREENS: { path: string; as: Persona; name: string }[] = [
  { name: "learner home", path: "/", as: "LEARNER" },
  {
    name: "the player",
    path: "/learn/workplace-safety-essentials/unt_workplace-safety-essentials_1_1",
    as: "LEARNER",
  },
  { name: "the admin dashboard", path: "/admin", as: "ADMIN" },
  { name: "reports", path: "/admin/reports", as: "ADMIN" },
];

for (const screen of DARK_SCREENS) {
  test(`${screen.name} has no axe violations in dark`, async ({ page }) => {
    await freshData(page);
    await signInAs(page, screen.as);
    await chooseTheme(page, "Dark");
    await page.goto(screen.path);

    await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });
    // The palette actually arrived, rather than the test passing on a light
    // page because the preference never took.
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

    await expectNoAxeViolations(page);
  });
}

test("the player is usable at 375 wide", async ({ page }) => {
  await freshData(page);
  await signInAs(page, "LEARNER");
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(
    "/learn/workplace-safety-essentials/unt_workplace-safety-essentials_1_1",
  );

  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

  // Nothing should push the page sideways at the narrowest size we support.
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "the page scrolls sideways at 375").toBeLessThanOrEqual(1);

  await expectNoAxeViolations(page);
});

test("a data table short of room keeps its select boxes clear", async ({ page }) => {
  await freshData(page);
  await signInAs(page, "ADMIN");
  await page.goto("/admin/courses");
  // The rows rather than aria-busy: the column under test only appears once
  // the table knows what can be done with them.
  await expect(
    page.getByRole("checkbox", { name: "Select all rows on this page" }),
  ).toBeVisible({
    timeout: 15_000,
  });
  await expect(
    page.getByRole("checkbox", { name: /^Select (?!all)/ }).first(),
  ).toBeVisible();
  await expect(page.locator("[aria-busy]")).toHaveCount(0);

  // Text a little wider than it renders here, as CI's fonts render it. The
  // table runs out of room and squeezes the one column that can give, the
  // select boxes, which once left the first sort button 8px from their centre
  // where WCAG 2.5.8 wants 12. It failed on CI and passed everywhere else.
  await page.addStyleTag({ content: "table { letter-spacing: 0.04em; }" });
  const squeezed = await page
    .locator("table")
    .evaluate(
      (table) =>
        table.getBoundingClientRect().width > (table.parentElement?.clientWidth ?? 0),
    );
  expect(squeezed, "the table should be short of room").toBe(true);

  await expectNoAxeViolations(page);
});
