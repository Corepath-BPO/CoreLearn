import { expect, test } from "@playwright/test";

import {
  expectNoAxeViolations,
  freshData,
  signInAs,
  chooseTheme,
  type Persona,
} from "../fixtures";

/**
 * An axe pass over one screen of each shape.
 *
 * Not every route: the shells and components are shared, so a violation in the
 * sidebar or in a data table would show up on any screen that uses them, and a
 * list of forty near-identical failures is a list nobody reads. These are the
 * distinct layouts — home, a list, a detail, the player, a builder, a form.
 */

/*
 * Longer than the default, because these are the tests most likely to be the
 * first thing that ever asks the dev server for a given route — there are
 * fourteen of them and they all hit different ones at once, so each can end
 * up queued behind somebody else's first compile. A page that is genuinely
 * broken still fails on the assertion rather than the clock.
 */
test.describe.configure({ timeout: 60_000 });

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
