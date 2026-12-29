import type { Page } from "@playwright/test";

import { expect, freshData, signInAs, test } from "../fixtures";

/**
 * The organisation's settings, section by section. See docs/DECISIONS.md 196.
 *
 * Each section saves on its own, so each test saves one and reads it back
 * where it shows: the sign-in page, the invite dialog, the owner's card.
 */

test.beforeEach(async ({ page }) => {
  await freshData(page);
  await signInAs(page, "ADMIN");
});

async function openSettings(page: Page) {
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { name: "General" })).toBeVisible({
    timeout: 15_000,
  });
}

test("the sections are listed, and each saves on its own", async ({ page }) => {
  await openSettings(page);

  const nav = page.getByRole("navigation", { name: "Settings sections" });
  for (const name of [
    "General",
    "Branding",
    "Learning",
    "Email and reminders",
    "Who can join",
    "Owner",
    "Danger zone",
  ]) {
    await expect(nav.getByRole("link", { name })).toBeVisible();
  }

  // Typing a number is never interrupted: 120 arrives as 120, not as 5, then 52.
  const learning = page.locator("#learning");
  await learning.getByLabel("Weekly learning goal").fill("120");
  await expect(learning.getByText("Unsaved changes")).toBeVisible();
  await learning.getByRole("button", { name: "Save changes" }).click();
  await expect(learning.getByText(/^Saved$/)).toBeVisible();

  await page.reload();
  await expect(page.locator("#learning").getByLabel("Weekly learning goal")).toHaveValue(
    "120",
  );
});

test("a help contact shows on the sign-in page", async ({ page }) => {
  await openSettings(page);
  const general = page.locator("#general");
  await general.getByLabel("Help contact").fill("help@northwind.example");
  await general.getByLabel("Time zone").fill("America/Chicago");
  await general.getByRole("button", { name: "Save changes" }).click();
  await expect(general.getByText(/^Saved$/)).toBeVisible();

  await page.goto("/login");
  await expect(
    page.getByRole("link", { name: "help@northwind.example" }),
  ).toHaveAttribute("href", "mailto:help@northwind.example");
});

test("allowed domains keep invitations to the company's addresses", async ({ page }) => {
  await openSettings(page);
  const access = page.locator("#access");
  await access.getByLabel("Allowed email domains").fill("@Northwind.Example");
  await access.getByRole("button", { name: "Add" }).click();
  await expect(access.getByText("@northwind.example", { exact: true })).toBeVisible();
  await access.getByRole("button", { name: "Save changes" }).click();
  await expect(access.getByText(/^Saved$/)).toBeVisible();

  await page.goto("/admin/users");
  await page.getByRole("button", { name: "Invite people" }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByText("Only @northwind.example addresses can be invited."),
  ).toBeVisible();
  await dialog.getByLabel("Email addresses").fill("someone@gmail.test");
  await expect(
    dialog.getByText(/someone@gmail\.test is not at an allowed domain/),
  ).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Send the invite" })).toBeDisabled();
});

test("the owner sees who owns it, can export, and must type the address to delete", async ({
  page,
}) => {
  await openSettings(page);

  const owner = page.locator("#owner");
  await expect(owner.getByText("(you)")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.locator("#danger").getByRole("button", { name: "Download" }).click();
  expect((await download).suggestedFilename()).toMatch(
    /^northwind-export-\d{4}-\d{2}-\d{2}\.json$/,
  );

  await page
    .locator("#danger")
    .getByRole("button", { name: "Delete organisation" })
    .click();
  const dialog = page.getByRole("dialog");
  const confirm = dialog.getByRole("button", { name: "Delete everything" });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/Type northwind to confirm/).fill("northwind");
  await expect(confirm).toBeEnabled();
  // Not pressed: this is the seed's organisation.
  await dialog.getByRole("button", { name: "Keep it" }).click();
  await expect(dialog).toBeHidden();
});

test("ownership is handed over, and the danger zone goes with it", async ({ page }) => {
  await openSettings(page);

  await page
    .locator("#owner")
    .getByRole("button", { name: "Hand over ownership" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("New owner").click();
  await page.getByRole("option").first().click();
  await dialog.getByRole("button", { name: "Hand over" }).click();
  await expect(dialog).toBeHidden();

  await expect(page.locator("#owner").getByText("(you)")).toHaveCount(0);
  await expect(page.locator("#danger")).toHaveCount(0);
  await expect(
    page.getByRole("navigation", { name: "Settings sections" }).getByRole("link", {
      name: "Danger zone",
    }),
  ).toHaveCount(0);
});

test("with self-enrolment off, the catalog offers no button that would only fail", async ({
  page,
}) => {
  // COR-29 F06: the button stayed, and pressing it was refused.
  await openSettings(page);
  const learning = page.locator("#learning");
  await learning.getByRole("switch", { name: "People can enrol themselves" }).click();
  await learning.getByRole("button", { name: "Save changes" }).click();
  await expect(learning.getByText(/^Saved$/)).toBeVisible();

  await signInAs(page, "LEARNER");
  await page.goto("/catalog");
  await expect(page.getByText(/Your administrator enrols people on them/)).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByRole("link", { name: "Details" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Add to my learning" })).toHaveCount(0);

  // The course's own page says the same. DECISIONS 320.
  await page.goto("/courses/giving-feedback-that-lands");
  await expect(
    page.getByText("Your administrator assigns this course.", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /add to my learning/i })).toHaveCount(0);
});
