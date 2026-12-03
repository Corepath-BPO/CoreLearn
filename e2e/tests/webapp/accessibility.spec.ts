import {
  expect,
  expectNoAxeViolations,
  freshData,
  signInAs,
  chooseTheme,
  test,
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
