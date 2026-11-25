import {
  createStaff,
  deleteStaff,
  E2E_STAFF,
  setWebsitePricing,
  target,
} from "../backend";
import { expect, test } from "../fixtures";

/**
 * The website's prices, set in the console (DECISIONS 258).
 *
 * A manager changes them on the Pricing screen, sees the website's sentence
 * change before saving, finds the change in the record, and the public route
 * the marketing site reads answers with the new numbers. The console has no
 * mock, so this runs against the API only.
 */

test.beforeEach(async () => {
  test.skip(target !== "api", "The console needs the real API.");
  await createStaff();
  await setWebsitePricing(400, 10);
});

test.afterEach(async () => {
  if (target !== "api") return;
  await setWebsitePricing(400, 10);
  await deleteStaff();
});

test("a manager changes the website's prices in the console", async ({ page }) => {
  const pricingPage = new URL("/pricing", test.info().project.use.baseURL);
  pricingPage.hostname = "console.localhost";

  await page.goto(pricingPage.toString());
  // Nobody is signed in to the console yet, so that was its sign-in page.
  await page.getByLabel("Email").fill(E2E_STAFF.email);
  await page.getByLabel("Password").fill(E2E_STAFF.password);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Pricing" })).toBeVisible();
  const price = page.getByLabel("Price per person, per month");
  await expect(price).toHaveValue("4");

  await price.fill("5.50");
  await page.getByLabel("Free for up to").fill("12");
  // The preview reads what is typed, before anything is saved.
  await expect(
    page.getByText("Free for up to 12 people, then $5.50 per person per month."),
  ).toBeVisible();

  await page.getByRole("button", { name: "Save prices" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Saved." })).toBeVisible();
  await expect(
    page.getByText(
      "Changed the Team price from $4 to $5.50 and the free plan from 10 people to 12 people",
    ),
  ).toBeVisible();

  // What the marketing site's server asks, here through the webapp's /api/v1.
  // From the page, not page.request: the browser resolves *.localhost, Node
  // on Windows does not.
  const pricing = await page.evaluate(async (): Promise<unknown> => {
    const response = await fetch("/api/v1/pricing");
    if (!response.ok) return { status: response.status };
    return (await response.json()) as unknown;
  });
  expect(pricing).toMatchObject({ teamPriceCents: 550, freeUpTo: 12 });
});
