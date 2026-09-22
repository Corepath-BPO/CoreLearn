import { expect, test, type Page } from "@playwright/test";

import { expectNoAxeViolations, freshData, signInAs } from "../fixtures";

/**
 * An organisation's colour, from the settings field to every screen.
 *
 * The unit tests prove the derivation clears AA for a spread of awkward
 * hexes. What they cannot prove is that the derived values reach the browser,
 * so this sets a colour through the admin screen and then reads the tokens
 * off the document — and runs axe against a themed page, which measures the
 * contrast the learner actually gets rather than the one we calculated.
 */

const DEFAULT_BRAND = "#7bc043";

async function setBrandColour(page: Page, hex: string): Promise<void> {
  await page.goto("/admin/settings");

  // Not just aria-busy: the field is empty until the tenant arrives, and
  // filling it before then is typed into a box that is about to be replaced.
  const field = page.getByLabel("Brand colour");
  await expect(field).toHaveValue(/^#[0-9a-f]{6}$/i, { timeout: 15_000 });
  await field.fill(hex);

  const save = page.getByRole("button", { name: "Save changes" });
  await expect(save, "the form should be dirty after a real change").toBeEnabled();
  await save.click();

  await expect(page.getByText(/^Saved$/)).toBeVisible();
}

function primaryToken(page: Page): Promise<string> {
  return page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--primary").trim(),
  );
}

test.beforeEach(async ({ page }) => {
  await freshData(page);
  await signInAs(page, "ADMIN");
});

test("a saved colour reaches every screen", async ({ page }) => {
  await setBrandColour(page, "#6a3fb8");
  expect(await primaryToken(page)).toBe("#6a3fb8");

  // A different route, to prove it is not scoped to the screen that set it.
  await page.goto("/admin/courses");
  expect(await primaryToken(page)).toBe("#6a3fb8");
});

/**
 * Without the pre-paint script every load would start green and turn purple,
 * on every page. The token being right immediately after `goto` is the only
 * way to tell that apart from React getting there quickly.
 */
test("the colour is there before the tenant has loaded", async ({ page }) => {
  await setBrandColour(page, "#6a3fb8");

  // Slow the mock right down, so the tenant cannot possibly have arrived by
  // the time the page has parsed. Anything the token says at that point came
  // from the cache, through the script, which is the whole point of it.
  await page.addInitScript(() => {
    const KEY = "corelearn.mock.config.v1";
    const config = JSON.parse(window.sessionStorage.getItem(KEY) ?? "{}") as Record<
      string,
      unknown
    >;
    window.sessionStorage.setItem(KEY, JSON.stringify({ ...config, latency: "slow" }));
  });

  await page.goto("/learning", { waitUntil: "domcontentloaded" });
  expect(await primaryToken(page)).toBe("#6a3fb8");
});

test("going back to the default hands the palette to the stylesheet", async ({
  page,
}) => {
  await setBrandColour(page, "#6a3fb8");
  await setBrandColour(page, DEFAULT_BRAND);

  // Nothing left on the element: the hand-built palette in theme.css is back
  // in charge rather than being shadowed by a generated copy of itself.
  const inline = await page.evaluate(() =>
    document.documentElement.style.getPropertyValue("--primary"),
  );
  expect(inline).toBe("");
  expect(await primaryToken(page)).toBe(DEFAULT_BRAND);
});

/**
 * A pale yellow is the case the derivation exists for: fine as a button fill,
 * illegible as a link. axe reads the computed colours, so this is the check
 * that the darkened text token is the one that actually renders.
 */
test("a themed page still passes axe, even on a colour that cannot be text", async ({
  page,
}) => {
  await setBrandColour(page, "#f2c200");

  await page.goto("/learning");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });
  await expectNoAxeViolations(page);

  await page.goto("/admin/courses");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });
  await expectNoAxeViolations(page);
});

/**
 * The logo slot, which is the other half of looking like your own product.
 *
 * The seed ships a stand-in customer logo, so the interesting paths are the
 * ones after that: taking it down, and what happens when the address is wrong.
 */
test("the organisation's logo stands in for ours", async ({ page }) => {
  await page.goto("/learning");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

  const header = page.getByRole("banner");
  await expect(header.getByRole("img", { name: "Northwind Group" })).toBeVisible();
  await expect(
    header.getByText("CoreLearn"),
    "a logo carries its own name, so ours does not sit beside it",
  ).toHaveCount(0);
});

test("clearing the logo gives the product mark back", async ({ page }) => {
  await page.goto("/admin/settings");
  const field = page.getByLabel("Logo");
  await expect(field).toHaveValue(/\S/, { timeout: 15_000 });

  await field.fill("");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();

  await page.goto("/learning");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });
  await expect(page.getByRole("banner").getByText("CoreLearn")).toBeVisible();
});

test("an address that loads nothing is called out before it is saved", async ({
  page,
}) => {
  await page.goto("/admin/settings");
  const field = page.getByLabel("Logo");
  await expect(field).toHaveValue(/\S/, { timeout: 15_000 });

  // A shape the contract accepts, pointing at nothing. The header would fall
  // back silently, so this screen is the only place it can be noticed.
  await field.fill("/media/there-is-no-logo-here.svg");
  await expect(page.getByText(/Nothing loaded from that address/)).toBeVisible();

  // A shape it does not accept is refused outright.
  await field.fill("northwind logo");
  await expect(page.getByText(/A web address, or blank for none/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
});

test("the settings screen says what it will do with the colour", async ({ page }) => {
  await page.goto("/admin/settings");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

  await page.getByLabel("Brand colour").fill("#f2c200");

  // Light colours get darkened for text, and an administrator who is not told
  // that will report it as a bug — or keep nudging the hex until the text
  // looks right and the buttons come out wrong.
  await expect(page.getByText(/Text and focus rings use #/)).toBeVisible();

  await page.getByLabel("Brand colour").fill("#2f4fb8");
  await expect(page.getByText(/dark enough to use everywhere/)).toBeVisible();
});
