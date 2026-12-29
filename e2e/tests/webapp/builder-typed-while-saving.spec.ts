import type { Page } from "@playwright/test";

import { target } from "../backend";
import { expect, freshData, signInAs, test } from "../fixtures";

/**
 * COR-87: what is typed while a save is running is still to save.
 *
 * The lesson's title, an assignment's brief and a quiz were each put back to
 * what had just been saved once the save finished, so anything typed in
 * between was gone, under a line that said "Saved".
 *
 * The mock answers from a timer, so the page's clock holds the save: "slow" is
 * at least 1.2 seconds a request, and only a tenth of a second is let go by
 * until the typing is done, however long that really takes.
 */

test.skip(target !== "mock", "Holding a save open is done with the mock's timer.");

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await freshData(page);
  await signInAs(page, "ADMIN");
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
});

/** A new lesson from one of the Add menu's groups. */
async function addLesson(page: Page, group: RegExp, kind: RegExp) {
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: group }).click();
  await page.getByRole("menuitem", { name: kind }).click();
}

async function slowRequests(page: Page) {
  await page.getByRole("button", { name: "Open the mock data toolbar" }).click();
  await page.getByRole("radio", { name: "Slow" }).click();
  await page.getByRole("button", { name: "Close the mock data toolbar" }).click();
}

/** Presses `save`, and types with the save still running. */
async function typeWhileSaving(page: Page, save: string, type: () => Promise<void>) {
  await slowRequests(page);
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1_000);
  await page.getByRole("button", { name: save, exact: true }).click();
  await page.clock.runFor(100);
  const saving = page.getByRole("button", { name: "Saving…" });
  await expect(saving).toBeVisible();
  await type();
  await expect(saving).toBeVisible();
  // Discard would put back what was there before the save, not what it stores.
  const discard = page.getByRole("button", { name: "Discard changes" });
  await expect.soft(discard).toBeDisabled();
  await page.clock.resume();
  await expect(saving).toBeHidden();
  await expect(discard).toBeEnabled();
}

test("a lesson's title typed while it saves is kept, and can be saved", async ({
  page,
}) => {
  await addLesson(page, /^Standard content/, /^Video/);
  // By id: Course home, still open while the lesson is being added, has a Title too.
  const title = page.locator("#unit-title");

  await title.fill("Fire doors");
  await typeWhileSaving(page, "Save", () => title.fill("Fire doors and exits"));

  await expect(title).toHaveValue("Fire doors and exits");
  await expect(page.getByText("Unsaved changes")).toBeVisible();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await page.reload();
  await expect(title).toHaveValue("Fire doors and exits");
});

test("an assignment's brief typed while it saves is kept, and can be saved", async ({
  page,
}) => {
  await addLesson(page, /^Learning activities/, /^Assignment/);
  const brief = page.getByRole("textbox", { name: "The brief", exact: true });

  await brief.fill("Walk the route.");
  await typeWhileSaving(page, "Save", () =>
    brief.fill("Walk the route. Note the exits."),
  );

  await expect(brief).toHaveValue("Walk the route. Note the exits.");
  await expect(page.getByText("Unsaved changes")).toBeVisible();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await page.reload();
  await expect(brief).toHaveValue("Walk the route. Note the exits.");
});

test("a quiz changed while it saves keeps the change, and can be saved", async ({
  page,
}) => {
  await addLesson(page, /^Learning activities/, /^Quiz/);
  const title = page.locator("#quiz-title");

  await title.fill("Fire safety");
  await typeWhileSaving(page, "Save the quiz", () => title.fill("Fire safety check"));

  await expect(title).toHaveValue("Fire safety check");
  await expect(page.getByText("Unsaved changes")).toBeVisible();

  await page.getByRole("button", { name: "Save the quiz" }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await page.reload();
  await expect(title).toHaveValue("Fire safety check");
});

test("text typed on Course home while a lesson is added is asked about, not lost", async ({
  page,
}) => {
  await slowRequests(page);
  const summary = page.locator("#course-summary");
  await expect(summary).toBeVisible();

  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1_000);
  await addLesson(page, /^Standard content/, /^Video/);
  await page.clock.runFor(100);
  await summary.fill("What to do when the alarm sounds, and where to go.");
  await page.clock.resume();

  // The new lesson is ready to open, and there is something to save first.
  const dialog = page.getByRole("alertdialog", { name: "Save your changes first?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(summary).toHaveValue("What to do when the alarm sounds, and where to go.");

  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await page.reload();
  await expect(summary).toHaveValue("What to do when the alarm sounds, and where to go.");
});
