import { expect, test } from "@playwright/test";

import { expectNoAxeViolations } from "../fixtures";

/**
 * The marketing site.
 *
 * Every page is static, so the flows worth testing are the ones that leave it:
 * the navigation, the calls to action, and the contact form — which is the
 * only place a visitor can get something wrong.
 */

const PAGES = ["/", "/features", "/pricing", "/contact"];

for (const path of PAGES) {
  test(`${path} renders and passes axe`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoAxeViolations(page);
  });
}

test("the header gets you to every page", async ({ page }) => {
  await page.goto("/");

  const nav = page.getByRole("navigation").first();
  await nav.getByRole("link", { name: "Pricing" }).click();
  await expect(page).toHaveURL(/\/pricing$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await nav.getByRole("link", { name: "Features" }).click();
  await expect(page).toHaveURL(/\/features$/);
});

test("the contact form says what is wrong before it composes anything", async ({
  page,
}) => {
  await page.goto("/contact");

  const form = page.locator("form").first();
  await form.getByRole("button", { name: /compose the email/i }).click();

  // The reason is written down rather than only coloured — WCAG 1.4.1.
  const problem = form.getByRole("alert").first();
  await expect(problem).toBeVisible();
  await expect(problem).not.toBeEmpty();

  // And filling it in clears the complaint.
  await form.getByLabel("Your name").fill("Priya Raman");
  await form.getByLabel("Email").fill("priya@example.org");
  await form
    .getByLabel("Message")
    .fill(
      "We have forty field engineers and an annual safety refresher that is " +
        "currently a spreadsheet. What would moving it look like?",
    );
  await expect(form.getByRole("alert")).toHaveCount(0);
});

test("every page is reachable from the footer", async ({ page }) => {
  await page.goto("/");

  const footer = page.getByRole("contentinfo");
  for (const path of ["/features", "/pricing", "/contact"]) {
    await expect(footer.locator(`a[href="${path}"]`).first()).toBeVisible();
  }
});

test("it holds together at 375 wide", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/pricing");

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "the page scrolls sideways at 375").toBeLessThanOrEqual(1);

  await expectNoAxeViolations(page);
});
