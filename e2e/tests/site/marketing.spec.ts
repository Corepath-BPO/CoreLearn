import { expect, expectNoAxeViolations, test } from "../fixtures";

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

/*
 * The landing page's pictures play only while they are on screen, and are
 * drawn finished until then. A line in one of them used to fade in as the page
 * loaded, thousands of pixels below the window, and the axe scan above failed
 * whenever it caught the fade half way. Scripts are off so this reads what the
 * server drew, with no timing in it.
 */
test.describe("before any script runs", () => {
  test.use({ javaScriptEnabled: false });

  test("the enrolment pictures are already finished", async ({ page }) => {
    await page.goto("/");

    const lines = page.getByText(/joined, and was enrolled\.$/);
    await expect(lines).toHaveCount(2);
    for (const line of await lines.all()) await expect(line).toHaveCSS("opacity", "1");
  });
});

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

/*
 * Who runs the site and where its mail goes (DECISIONS 073, COR-66). The site
 * went live calling itself a demonstration, with addresses at a reserved
 * domain that no mail can reach. The company and the address are written out
 * here rather than imported from lib/site.ts, so changing one there has to be
 * meant twice.
 */
const COMPANY = "CorepathBPO";
const CONTACT_ADDRESS = "support@corelearn.academy";

for (const path of PAGES) {
  test(`${path} gives the real company and an address that can receive mail`, async ({
    page,
  }) => {
    await page.goto(path);

    await expect(page.getByRole("contentinfo")).toContainText(
      new RegExp(`© \\d{4} ${COMPANY}$`),
    );

    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/demonstration product|not a real company/i);
    // An address, not the `corelearn.example/v/…` in the landing page's pictures.
    expect(text).not.toMatch(/@\S+\.example\b/i);

    // Every one of them, wherever it is on the page.
    const links = await page
      .locator('a[href^="mailto:"]')
      .evaluateAll((found) => found.map((link) => link.getAttribute("href") ?? ""));
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(new URL(link).pathname).toBe(CONTACT_ADDRESS);
  });
}

test("the contact form composes to the real address", async ({ page }) => {
  await page.goto("/contact");

  // A mailto: leaves the browser, so there is no page or request to look at.
  // The browser does say where it was asked to go.
  const browser = await page.context().newCDPSession(page);
  await browser.send("Page.enable");
  const asked = new Promise<string>((resolve) => {
    browser.on("Page.frameRequestedNavigation", ({ url }) => {
      if (url.startsWith("mailto:")) resolve(url);
    });
  });

  const form = page.locator("form").first();
  await form.getByLabel("Your name").fill("Priya Raman");
  await form.getByLabel("Email").fill("priya@example.org");
  await form.getByLabel("Message").fill("Forty field engineers and a yearly refresher.");
  await form.getByRole("button", { name: /compose the email/i }).click();

  const message = new URL(await asked);
  expect(message.pathname).toBe(CONTACT_ADDRESS);
  expect(message.searchParams.get("body")).toContain("Forty field engineers");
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

/*
 * Next's image optimiser is switched off (DECISIONS 282): nothing on the site
 * uses next/image, and the optimiser is where Next's worst advisories have
 * been. Asked to resize an image that exists, at a size and quality Next's
 * defaults accept, it would answer 200; switched off, the route is not there.
 */
test("does not serve Next's image optimiser", async ({ request }) => {
  const response = await request.get("/_next/image?url=%2Ficon-192.png&w=64&q=75");
  expect(response.status()).toBe(404);
});
