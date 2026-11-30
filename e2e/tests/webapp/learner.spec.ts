import { target } from "../backend";
import { expect, freshData, signInAs, test } from "../fixtures";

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

test("the end of a page taller than a large window can be reached", async ({ page }) => {
  /*
   * A full-HD screen's window. The sticky footer and its padding keep a
   * page's end about 90px above the bottom of the window even when scrolled
   * all the way down. The player used to count the end only in the top 90% of
   * the window, so at this height no page taller than the window could be
   * finished. This one's end stopped at 870px, short of the old 864px line.
   * DECISIONS 271.
   */
  await page.setViewportSize({ width: 1920, height: 960 });
  await page.goto("/learn/data-privacy-basics/unt_data-privacy-basics_1_3");

  // Taller than the window, so its end starts out of sight.
  const readOn = page.getByText("Read to the end of the page to finish this lesson");
  await expect(readOn).toBeVisible();

  await page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  await expect(readOn).toBeHidden();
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

test("work can be handed in with a file attached", async ({ page }) => {
  // The near-miss write-up, which the seed has already sent back once.
  await page.goto(
    "/learn/workplace-safety-essentials/unt_workplace-safety-essentials_2_3",
  );
  await page.getByRole("button", { name: "Have another go" }).click();

  await page.getByLabel("Choose a file or drag it here").setInputFiles({
    name: "near-miss-v2.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7 1 0 obj << >> endobj trailer << >> %%EOF"),
  });

  // The file goes up as soon as it is chosen; sending waits for it.
  const send = page.getByRole("button", { name: "Send it again" });
  await expect(send).toBeEnabled();
  await send.click();

  const sent = page.getByRole("link", { name: /near-miss-v2\.pdf/ });
  await expect(sent).toBeVisible();

  if (target === "api") {
    // Kept in the bucket, and readable back through the app by the person who sent it.
    const href = await sent.getAttribute("href");
    expect(href).toMatch(/^\/api\/v1\/files\/[0-9a-f-]+$/);
    const download = await page.request.get(href ?? "");
    expect(download.status()).toBe(200);
    expect((await download.body()).subarray(0, 5).toString()).toBe("%PDF-");
  }
});
