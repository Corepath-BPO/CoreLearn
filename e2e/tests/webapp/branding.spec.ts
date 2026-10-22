import type { Page } from "@playwright/test";

import { target } from "../backend";
import {
  expect,
  expectNoAxeViolations,
  freshData,
  hideDevToolbar,
  signInAs,
  test,
} from "../fixtures";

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
  const field = page.getByLabel("Brand colour", { exact: true });
  await expect(field).toHaveValue(/^#[0-9a-f]{6}$/i, { timeout: 15_000 });
  await field.fill(hex);

  const save = page.locator("#branding").getByRole("button", { name: "Save changes" });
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
  await expect(header.getByRole("img", { name: "Northwind Academy" })).toBeVisible();
  await expect(
    header.getByText("Northwind Academy"),
    "a wide logo carries its own name, so no wordmark sits beside it",
  ).toHaveCount(0);
});

/**
 * Not every logo spells the name out. A square one is a symbol — at header
 * height any words in it are too small to read — and the name disappearing
 * when one was uploaded is how this was found.
 */
test("a square logo keeps the name beside it", async ({ page }) => {
  await page.goto("/admin/settings");
  const field = page.getByRole("textbox", { name: "Logo", exact: true });
  await expect(field).toHaveValue(/\S/, { timeout: 15_000 });
  const branding = page.locator("#branding");
  await expect(branding.getByText(/the header shows it on its own/)).toBeVisible();

  await field.fill("/media/northwind-mark.svg");
  await expect(
    branding.getByText(/the header shows your platform name beside it/),
  ).toBeVisible();
  await branding.getByRole("button", { name: "Save changes" }).click();
  await expect(branding.getByText(/^Saved$/)).toBeVisible();

  await page.goto("/learning");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

  const header = page.getByRole("banner");
  await expect(header.locator('img[src="/media/northwind-mark.svg"]')).toBeVisible();
  await expect(header.getByText("Northwind Academy", { exact: true })).toBeVisible();
  // The picture is decorative beside the name, or the name is read out twice.
  await expect(header.getByRole("img", { name: "Northwind Academy" })).toHaveCount(0);
});

test("clearing the logo gives the product mark back", async ({ page }) => {
  await page.goto("/admin/settings");
  // By role: the field and the file picker both answer to "logo".
  const field = page.getByRole("textbox", { name: "Logo", exact: true });
  await expect(field).toHaveValue(/\S/, { timeout: 15_000 });

  await field.fill("");
  await page.locator("#branding").getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();

  await page.goto("/learning");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

  // Not our mark, though. Without a logo the header falls back to the
  // organisation's monogram beside its name, so there is no CoreLearn
  // anything in a product somebody else's staff signs in to. The monogram
  // itself is decorative — components.test.tsx has the letters.
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Northwind Academy" })).toBeVisible();
  await expect(header.getByText("CoreLearn")).toHaveCount(0);
});

/**
 * The tab is the one piece of this the server cannot do in phase 1, so it is
 * the one worth checking still works after a client-side navigation — which
 * is where an implementation that only ran once would come apart.
 */
test("the browser tab carries the organisation, not the vendor", async ({ page }) => {
  await page.goto("/learning");
  await expect(page).toHaveTitle("My learning · Northwind Academy");

  await page.getByRole("link", { name: "Catalog" }).first().click();
  await expect(page).toHaveTitle("Catalog · Northwind Academy");

  await page.goBack();
  await expect(page).toHaveTitle("My learning · Northwind Academy");
});

/**
 * The manifest is the one surface a client component cannot reach: the
 * browser fetches it outside the page. So the check is that the link asks for
 * credentials and the route answers with the tenant's name — without the
 * attribute the fetch is anonymous and every organisation silently gets ours,
 * which is exactly how this was broken when it looked finished.
 */
test("the installed app takes the organisation's name and colour", async ({ page }) => {
  await page.goto("/learning");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

  const link = page.locator('link[rel="manifest"]');
  await expect(link).toHaveAttribute("crossorigin", "use-credentials");
  await expect(link, "one link, not Next's as well as ours").toHaveCount(1);

  const branded = await page.evaluate(async () => {
    const res = await fetch("/manifest.webmanifest", { credentials: "include" });
    return (await res.json()) as { name: string; short_name: string };
  });
  expect(branded.name).toBe("Northwind Academy");
  expect(branded.short_name, "a home screen shows about a dozen characters").toBe(
    "Northwind",
  );

  const anonymous = await page.evaluate(async () => {
    const res = await fetch("/manifest.webmanifest", { credentials: "omit" });
    return (await res.json()) as { name: string };
  });
  expect(anonymous.name, "no cookie, no tenant, our name").toBe("CoreLearn");
});

/**
 * The organisation and the name it gives its platform are two different
 * things, and the certificate is where mixing them up would actually cost
 * somebody something: an auditor checks a company, not an LMS.
 */
test("a certificate carries the organisation, not the product name", async ({ page }) => {
  await signInAs(page, "LEARNER");
  await page.goto("/certificates");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

  // The tab is the product; the document is the company.
  await expect(page).toHaveTitle("Certificates · Northwind Academy");
  await expect(page.getByText("Northwind Group").first()).toBeVisible();
});

/**
 * Not everything is theirs. The public certificate check is the platform
 * vouching for a claim the organisation made, and it says so.
 */
test("the verification page stays the vendor's", async ({ page }) => {
  await page.goto("/verify/NW-1234-5678");

  await expect(page.getByText("CoreLearn")).toBeVisible();
  await expect(page.getByText("Northwind Group")).toHaveCount(0);
});

/**
 * Uploading is the path an organisation without a hosted logo takes, and in
 * phase 1 it ends with the picture itself in the tenant record. Driving a
 * real file picker is the only way to know the whole chain works: chosen,
 * read, validated, saved, and rendered in a header on another screen.
 */
test("a logo can be uploaded from this machine", async ({ page }) => {
  await page.goto("/admin/settings");
  const address = page.getByRole("textbox", { name: "Logo", exact: true });
  await expect(address).toBeVisible({ timeout: 15_000 });

  await page.getByLabel("Upload a logo", { exact: true }).setInputFiles({
    name: "acme.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 40">' +
        '<rect width="120" height="40" fill="#2f4fb8"/></svg>',
    ),
  });

  // The address box gives way: an uploaded file's address is a uuid, and the
  // mock's is the picture itself, and neither is anything to read or edit.
  await expect(page.getByText("A file you uploaded.")).toBeVisible();
  await expect(address).toHaveCount(0);

  await page.locator("#branding").getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();

  await page.goto("/learning");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

  const logo = page.getByRole("banner").getByRole("img", { name: "Northwind Academy" });
  await expect(logo).toBeVisible();
  // Against the API, a file in the bucket served through the app's own
  // origin; on the mock, which has no bucket, the picture itself.
  await expect(logo).toHaveAttribute(
    "src",
    target === "api" ? /^\/api\/v1\/files\/[0-9a-f-]+$/ : /^data:image\/svg\+xml;base64,/,
  );
  // And it drew: an address that 404s would still be visible as an <img>.
  await expect
    .poll(() => logo.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
});

test("a file that only claims to be a picture is refused by the API", async ({
  page,
}) => {
  // The mock reads names and sizes; reading the bytes is the API's job.
  test.skip(target !== "api", "Only the API reads a file's bytes.");

  await page.goto("/admin/settings");
  await expect(page.getByRole("textbox", { name: "Logo", exact: true })).toBeVisible({
    timeout: 15_000,
  });

  await page.getByLabel("Upload a logo", { exact: true }).setInputFiles({
    name: "logo.png",
    mimeType: "image/png",
    buffer: Buffer.from("<html><script>alert(1)</script></html>"),
  });

  await expect(
    page.getByText("That file is named .png but is not one.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByText("A file you uploaded.")).toHaveCount(0);
});

/**
 * The collapsed rail is 64px, which is the whole reason a second picture
 * exists: a wordmark shrunk to fit it is a texture rather than a logo.
 */
test("the collapsed sidebar uses the square mark", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

  await hideDevToolbar(page);
  await page.getByRole("button", { name: /collapse the sidebar/i }).click();

  const mark = page.locator('a[href="/admin"] img');
  await expect(mark).toHaveAttribute("src", "/media/northwind-mark.svg");

  // Square and small enough for the rail, rather than a wordmark letterboxed
  // down to a smear.
  //
  // Polled, because the width is `auto`: until the SVG has actually loaded
  // the element has no intrinsic size and measures zero, which is a race the
  // src assertion above does not have and this one lost once in twenty runs.
  await expect
    .poll(async () => {
      const box = await mark.boundingBox();
      if (!box || box.width === 0 || box.height === 0) return null;
      return { square: box.width === box.height, width: box.width };
    })
    .toEqual({ square: true, width: 28 });
});

test("without a mark the collapsed sidebar shrinks the logo instead", async ({
  page,
}) => {
  await page.goto("/admin/settings");
  const field = page.getByRole("textbox", { name: "Small logo", exact: true });
  await expect(field).toHaveValue(/\S/, { timeout: 15_000 });

  await field.fill("");
  await page.locator("#branding").getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();

  await page.goto("/admin");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });
  await hideDevToolbar(page);
  await page.getByRole("button", { name: /collapse the sidebar/i }).click();

  // The full logo, capped to fit. Worse than a mark drawn for the size, and
  // still better than showing the vendor's inside somebody else's product.
  await expect(page.locator('a[href="/admin"] img')).toHaveAttribute(
    "src",
    "/media/northwind-logo.svg",
  );
});

test("a mark that is not square is allowed, and said so", async ({ page }) => {
  await page.goto("/admin/settings");
  const field = page.getByRole("textbox", { name: "Small logo", exact: true });
  await expect(field).toHaveValue(/\S/, { timeout: 15_000 });

  // The wide logo in the square box: a real mistake, and not one worth
  // blocking a save over, so it is advice rather than an error.
  await field.fill("/media/northwind-logo.svg");
  await expect(page.getByText(/wider than it is tall/)).toBeVisible();
  await expect(
    page.locator("#branding").getByRole("button", { name: "Save changes" }),
  ).toBeEnabled();
});

test("a file that is not a logo is refused before it is saved", async ({ page }) => {
  await page.goto("/admin/settings");
  const address = page.getByRole("textbox", { name: "Logo", exact: true });
  await expect(address).toBeVisible({ timeout: 15_000 });

  await page.getByLabel("Upload a logo", { exact: true }).setInputFiles({
    name: "handbook.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4 not a logo"),
  });
  await expect(
    page.getByText("This takes PNG, JPG, JPEG, WEBP or SVG files."),
  ).toBeVisible();

  // Too big, with the size in the message rather than just "too big".
  await page.getByLabel("Upload a logo", { exact: true }).setInputFiles({
    name: "enormous.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(1.5 * 1024 * 1024),
  });
  await expect(
    page.getByText("That file is 1.5MB. The limit here is 1MB."),
  ).toBeVisible();

  // And nothing was taken: the seeded logo is still what is set.
  await expect(address, "a refused file leaves the old one alone").toHaveValue(
    "/media/northwind-logo.svg",
  );
});

test("an address that loads nothing is called out before it is saved", async ({
  page,
}) => {
  await page.goto("/admin/settings");
  // By role: the field and the file picker both answer to "logo".
  const field = page.getByRole("textbox", { name: "Logo", exact: true });
  await expect(field).toHaveValue(/\S/, { timeout: 15_000 });

  // A shape the contract accepts, pointing at nothing. The header would fall
  // back silently, so this screen is the only place it can be noticed.
  await field.fill("/media/there-is-no-logo-here.svg");
  await expect(page.getByText(/Nothing loaded from that address/)).toBeVisible();

  // A shape it does not accept is refused outright.
  await field.fill("northwind logo");
  await expect(page.getByText(/A web address, or blank for none/)).toBeVisible();
  await expect(
    page.locator("#branding").getByRole("button", { name: "Save changes" }),
  ).toBeDisabled();
});

test("the settings screen says what it will do with the colour", async ({ page }) => {
  await page.goto("/admin/settings");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

  await page.getByLabel("Brand colour", { exact: true }).fill("#f2c200");

  // Light colours get darkened for text, and an administrator who is not told
  // that will report it as a bug — or keep nudging the hex until the text
  // looks right and the buttons come out wrong.
  await expect(page.getByText(/slightly darker shade of it/)).toBeVisible();

  await page.getByLabel("Brand colour", { exact: true }).fill("#2f4fb8");
  await expect(page.getByText(/dark enough to use everywhere/)).toBeVisible();
});
