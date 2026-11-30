import { expect, freshData, signInAs, test } from "../fixtures";

/**
 * Admin, instructor and learner: three views, and the switch between them.
 * DECISIONS 216.
 *
 * The seeded instructor teaches New Hire Onboarding among others, and not
 * Workplace Safety Essentials, which stands for somebody else's course.
 */

test.beforeEach(async ({ page }) => {
  await freshData(page);
});

test("an administrator switches between admin, instructor and learner", async ({
  page,
}) => {
  await signInAs(page, "ADMIN");
  await page.goto("/admin");

  await page.getByRole("button", { name: "Switch view, now Admin" }).click();
  await page.getByRole("menuitem", { name: /^Instructor/ }).click();

  await expect(page).toHaveURL(/\/teach$/);
  await expect(page.getByRole("heading", { level: 1, name: "Teaching" })).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Teaching" });
  await expect(nav.getByRole("link", { name: "My courses" })).toBeVisible();
  // The organisation's screens stay in administration.
  await expect(nav.getByRole("link", { name: "Users" })).toHaveCount(0);

  await page.getByRole("button", { name: "Switch view, now Instructor" }).click();
  await page.getByRole("menuitem", { name: /^Learner/ }).click();
  await expect(
    page.getByRole("button", { name: "Switch view, now Learner" }),
  ).toBeVisible();
});

test("an instructor works on their own courses, in the instructor area", async ({
  page,
}) => {
  await signInAs(page, "INSTRUCTOR");

  // Administration's address takes them to the same page in their area.
  await page.goto("/admin/courses");
  await expect(page).toHaveURL(/\/teach\/courses$/);
  await expect(page.getByRole("heading", { level: 1, name: "My courses" })).toBeVisible();
  await expect(page.getByRole("link", { name: "New Hire Onboarding" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Workplace Safety Essentials" }),
  ).toHaveCount(0);

  // A course opens in the builder without leaving the area.
  await page.getByRole("link", { name: "New Hire Onboarding" }).click();
  await expect(page).toHaveURL(/\/teach\/courses\/[^/?]+/);
  await expect(page.getByRole("link", { name: "All courses" })).toHaveAttribute(
    "href",
    "/teach/courses",
  );

  // Instructor and Learner to switch between, and no Admin.
  await page.getByRole("button", { name: "Switch view, now Instructor" }).click();
  await expect(page.getByRole("menuitem", { name: /^Learner/ })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: /^Admin/ })).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Their learners' enrolments name the courses they teach. In production the
  // course list once landed after the enrolments and every row read "Unknown
  // course" for good.
  await page.goto("/teach/enrollments");
  await expect(page.getByRole("heading", { level: 1, name: "Enrolments" })).toBeVisible();
  await expect(
    page.getByRole("cell", { name: "New Hire Onboarding" }).first(),
  ).toBeVisible();
  await expect(page.getByRole("cell", { name: "Unknown course" })).toHaveCount(0);
});

test("a learner has one view, and no switch", async ({ page }) => {
  await signInAs(page, "LEARNER");
  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Account menu for/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Switch view/ })).toHaveCount(0);
});
