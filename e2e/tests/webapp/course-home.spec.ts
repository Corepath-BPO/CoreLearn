import { expect, expectNoAxeViolations, freshData, signInAs, test } from "../fixtures";

/**
 * The course page for somebody who is not on the course, and what it says
 * about finishing. DECISIONS 320.
 */

test.beforeEach(async ({ page }) => {
  await freshData(page);
});

test("a learner adds a catalog course and starts it in one press", async ({ page }) => {
  await signInAs(page, "LEARNER");
  await page.goto("/catalog");
  await page
    .getByRole("listitem")
    .filter({ hasText: "Giving Feedback That Lands" })
    .getByRole("link", { name: "Details" })
    .click();

  const main = page.getByRole("main");
  const crumbs = main.getByRole("navigation", { name: "Breadcrumb" });
  const card = main.getByRole("complementary", { name: "Your progress" });
  await expect(crumbs.getByRole("link", { name: "Catalog" })).toBeVisible();
  await expect(card.getByRole("heading", { name: "Not enrolled yet" })).toBeVisible();
  await expect(card).toContainText(/Starts with Module 1, .+: .+/);
  // A lesson would only refuse them until they are on the course.
  await expect(main.locator('a[href^="/learn/"]')).toHaveCount(0);
  await expectNoAxeViolations(page);

  await card.getByRole("button", { name: "Add to my learning and start" }).click();
  await expect(page).toHaveURL(/\/learn\/giving-feedback-that-lands\/.+_1_1$/);
  await expect(page.getByRole("contentinfo").getByRole("button").first()).toBeVisible();

  // And it is theirs now.
  await page.goto("/courses/giving-feedback-that-lands");
  await expect(card.getByRole("link", { name: /start course|continue/i })).toBeVisible();
  await expect(crumbs.getByRole("link", { name: "My learning" })).toBeVisible();
  await expect(main.locator('a[href^="/learn/"]').first()).toBeVisible();
});

test("a course only an administrator assigns has no button, and says so", async ({
  page,
}) => {
  await signInAs(page, "LEARNER");
  await page.goto("/courses/anti-bribery-and-corruption");

  const main = page.getByRole("main");
  await expect(
    main.getByText("Your administrator assigns this course.", { exact: true }),
  ).toBeVisible();
  await expect(main.getByRole("button", { name: /add to my learning/i })).toHaveCount(0);
  await expect(main.locator('a[href^="/learn/"]')).toHaveCount(0);
});

test("somebody who builds courses previews one, and is not put on it", async ({
  page,
}) => {
  await signInAs(page, "ADMIN");
  await page.goto("/courses/giving-feedback-that-lands");

  const main = page.getByRole("main");
  const card = main.getByRole("complementary", { name: "Your progress" });
  await expect(card.getByRole("link", { name: "Preview course" })).toBeVisible();
  await expect(main.getByRole("button", { name: /add to my learning/i })).toHaveCount(0);
});

test("how you finish is the course's own rule, on a phone too", async ({ page }) => {
  await signInAs(page, "LEARNER");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/courses/handling-difficult-conversations?from=home");

  const main = page.getByRole("main");
  await expect(
    main.getByText(/^You finish this course when you complete all \d+ lessons/),
  ).toBeVisible();
  await expect(main.getByText(/^Starts with Module 1, Before you start: /)).toBeVisible();
  await expect(
    main
      .getByRole("navigation", { name: "Breadcrumb" })
      .getByRole("link", { name: "Home" }),
  ).toBeVisible();
});

test("on a phone, a PDF's zoom controls are clear of its page", async ({ page }) => {
  await signInAs(page, "LEARNER");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/learn/fire-safety-and-evacuation/unt_fire-safety-and-evacuation_1_2");

  const viewer = page.getByRole("region", { name: "PDF viewer" });
  const canvas = viewer.locator(".react-pdf__Page canvas:visible").first();
  await expect(canvas).toBeVisible({ timeout: 20_000 });

  const zoom = await viewer.getByRole("toolbar", { name: "Zoom" }).boundingBox();
  const sheet = await canvas.boundingBox();
  if (!zoom || !sheet) throw new Error("the viewer has no size");
  expect(sheet.y, "the page starts under the controls").toBeGreaterThanOrEqual(
    zoom.y + zoom.height,
  );
});
