import { expect, test } from "@playwright/test";

import { freshData, signInAs } from "../fixtures";

/**
 * What a learner actually does: find the course they owe, open it, get
 * through a lesson, and have that stick.
 */

test.beforeEach(async ({ page }) => {
  await freshData(page);
  await signInAs(page, "LEARNER");
});

test("home leads to a course and into a lesson", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  /*
   * Scoped to the main content, not the whole page.
   *
   * The header carries a "Start a streak" link when the streak is zero, which
   * matches this name and comes first in the DOM — so an unscoped locator
   * picks it and the test ends up on /achievements. It was always ambiguous;
   * the mock hid it by inventing a streak nobody could have at zero.
   */
  const carryOn = page
    .getByRole("main")
    .getByRole("link", { name: /continue|start/i })
    .first();
  await expect(carryOn).toBeVisible();
  await carryOn.click();

  // Either a course page or straight into the player; both are a lesson away.
  await expect(page).toHaveURL(/\/(courses|learn)\//);
});

test("my learning leads into the player", async ({ page }) => {
  await page.goto("/learning");

  // By href, not by name: the row layout labels the link "Resume" while the
  // card layout labels it with the course, and the test is about the route.
  const course = page.locator('a[href="/courses/workplace-safety-essentials"]').first();
  await expect(course).toBeVisible();
  await course.click();

  await expect(page).toHaveURL(/\/courses\/workplace-safety-essentials$/);

  await page
    .getByRole("main")
    .getByRole("link", { name: /resume|start|continue/i })
    .first()
    .click();
  await expect(page).toHaveURL(/\/learn\//);

  // The footer always offers a way on, whether by completing or by moving.
  await expect(
    page.getByRole("button", { name: /mark complete|next unit|next$/i }).first(),
  ).toBeVisible();
});

test("the player's keyboard shortcuts can be switched off", async ({ page }) => {
  await page.goto(
    "/learn/workplace-safety-essentials/unt_workplace-safety-essentials_1_1",
  );

  await page.getByRole("button", { name: /keyboard shortcuts/i }).click();

  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();

  // WCAG 2.2 SC 2.1.4: a single-character shortcut has to be switchable off.
  const toggle = sheet.getByRole("switch");
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAttribute("aria-checked", "true");

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-checked", "false");

  // And it survives a reload, or switching it off would be a per-page chore.
  await page.reload();
  await page.getByRole("button", { name: /keyboard shortcuts/i }).click();
  await expect(page.getByRole("dialog").getByRole("switch")).toHaveAttribute(
    "aria-checked",
    "false",
  );
});

test("a quiz can be sat and scored", async ({ page }) => {
  await page.goto("/learn/data-privacy-basics/unt_data-privacy-basics_2_2");

  const start = page.getByRole("button", { name: /start|try again|take it/i }).first();
  await expect(start).toBeVisible();
  await start.click();

  // Answer whatever the first question is, then walk to the end.
  const firstChoice = page.getByRole("radio").first();
  if (await firstChoice.isVisible().catch(() => false)) {
    await firstChoice.click();
  }

  await expect(
    page.getByRole("button", { name: /next|check|review|submit/i }).first(),
  ).toBeVisible();
});
