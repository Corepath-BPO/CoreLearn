import type { Locator, Page } from "@playwright/test";

import { target } from "../backend";
import { expect, freshData, signInAs, test } from "../fixtures";

/**
 * COR-95: what is typed while a save is running is still to save, in the
 * organisation's settings and the certificate designer.
 *
 * The same fault the course builder had (COR-87), and tested the same way:
 * the page's clock holds the mock's answer until the typing is done.
 */

test.skip(target !== "mock", "Holding a save open is done with the mock's timer.");

test.beforeEach(async ({ page }) => {
  await page.clock.install();
  await freshData(page);
  await signInAs(page, "ADMIN");
});

/** Presses `save` in `form`, and types with the save still running. */
async function typeWhileSaving(
  page: Page,
  form: Locator,
  save: string,
  type: () => Promise<void>,
) {
  await page.getByRole("button", { name: "Open the mock data toolbar" }).click();
  await page.getByRole("radio", { name: "Slow" }).click();
  await page.getByRole("button", { name: "Close the mock data toolbar" }).click();

  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1_000);
  await form.getByRole("button", { name: save, exact: true }).click();
  await page.clock.runFor(100);
  const saving = form.getByRole("button", { name: "Saving…" });
  await expect(saving).toBeVisible();
  await type();
  await expect(saving).toBeVisible();
  const discard = form.getByRole("button", { name: "Discard", exact: true });
  // Nothing to go back to while a new template is being made.
  if (save !== "Create template") await expect(discard).toBeDisabled();
  await page.clock.resume();
  await expect(saving).toBeHidden();
  await expect(discard).toBeEnabled();
}

/** One text field of each section of the settings page that saves. */
const SECTIONS = [
  { section: "General", field: "Platform name", sent: "Acme", typed: "Acme Academy" },
  { section: "Branding", field: "Brand colour", sent: "#205080", typed: "#803020" },
  { section: "Learning", field: "Weekly learning goal", sent: "120", typed: "150" },
  {
    section: "Email and reminders",
    field: "Reply-to address",
    sent: "training@example.com",
    typed: "learning@example.com",
  },
];

for (const { section, field, sent, typed } of SECTIONS) {
  test(`settings, ${section}: what is typed while it saves is kept`, async ({ page }) => {
    await page.goto("/admin/settings");
    const form = page.getByRole("form", { name: section, exact: true });
    const input = form.getByLabel(field, { exact: true });

    await input.fill(sent);
    await typeWhileSaving(page, form, "Save changes", () => input.fill(typed));

    await expect(input).toHaveValue(typed);
    await expect(form.getByText("Unsaved changes")).toBeVisible();

    await form.getByRole("button", { name: "Save changes" }).click();
    await expect(form.getByText(/^Saved$/)).toBeVisible();
    await page.reload();
    await expect(input).toHaveValue(typed);
  });
}

test("settings, Who can join: a domain added while it saves is kept", async ({
  page,
}) => {
  await page.goto("/admin/settings");
  const form = page.getByRole("form", { name: "Who can join", exact: true });
  const domain = form.getByLabel("Allowed email domains", { exact: true });
  const allowed = form.getByRole("list", { name: "Allowed domains" });

  await domain.fill("first.example.com");
  await domain.press("Enter");
  await typeWhileSaving(page, form, "Save changes", async () => {
    await domain.fill("second.example.com");
    await domain.press("Enter");
  });

  await expect(allowed.getByRole("listitem")).toHaveCount(2);
  await expect(form.getByText("Unsaved changes")).toBeVisible();

  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.getByText(/^Saved$/)).toBeVisible();
  await page.reload();
  await expect(allowed.getByRole("listitem")).toHaveCount(2);
});

test("a certificate template's name typed while it saves is kept", async ({ page }) => {
  await page.goto("/admin/certificates");
  await page
    .getByRole("region", { name: "Templates" })
    .getByRole("link", { name: /^Edit/ })
    .first()
    .click();
  const form = page.locator("form").filter({ has: page.locator("#template-name") });
  const name = form.locator("#template-name");

  await name.fill("Forklift licence");
  await typeWhileSaving(page, form, "Save changes", () =>
    name.fill("Forklift licence, level 2"),
  );

  await expect(name).toHaveValue("Forklift licence, level 2");
  await expect(form.getByText("Unsaved changes")).toBeVisible();

  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.getByText(/^Saved$/)).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue("Forklift licence, level 2");
});

test("a new certificate template keeps what is typed while it is made", async ({
  page,
}) => {
  await page.goto("/admin/certificates/templates/new");
  const form = page.locator("form").filter({ has: page.locator("#template-name") });
  const name = form.locator("#template-name");

  await name.fill("Forklift licence");
  await typeWhileSaving(page, form, "Create template", () =>
    name.fill("Forklift licence, level 2"),
  );

  // It has its own address now, and the rest is still to save to it.
  await expect(page).toHaveURL(/\/admin\/certificates\/templates\/(?!new$)[^/]+$/);
  await expect(name).toHaveValue("Forklift licence, level 2");
  await expect(form.getByText("Unsaved changes")).toBeVisible();

  await form.getByRole("button", { name: "Save changes" }).click();
  await expect(form.getByText(/^Saved$/)).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue("Forklift licence, level 2");

  // One template, not one for each save.
  await page.goto("/admin/certificates");
  await expect(
    page.getByRole("region", { name: "Templates" }).getByText(/^Forklift licence/),
  ).toHaveCount(1);
});

test("Back to a certificate template just made opens it, not an empty new one", async ({
  page,
}) => {
  await page.goto("/admin/certificates/templates/new");
  const name = page.locator("#template-name");
  await name.fill("Forklift licence");
  await page.getByRole("button", { name: "Create template" }).click();
  await expect(page.getByRole("heading", { name: "Forklift licence" })).toBeVisible();

  await page.getByRole("main").getByRole("link", { name: "Certificates" }).click();
  await expect(page.getByRole("region", { name: "Templates" })).toBeVisible();
  await page.goBack();

  await expect(name).toHaveValue("Forklift licence");
  await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();
});

test("leaving while a certificate template is made stays where it went", async ({
  page,
}) => {
  await page.goto("/admin/certificates/templates/new");
  await page.locator("#template-name").fill("Forklift licence");
  await page.getByRole("button", { name: "Open the mock data toolbar" }).click();
  await page.getByRole("radio", { name: "Slow" }).click();
  await page.getByRole("button", { name: "Close the mock data toolbar" }).click();

  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1_000);
  await page.getByRole("button", { name: "Create template" }).click();
  await page.clock.runFor(100);
  await expect(page.getByRole("button", { name: "Saving…" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Certificates" }).click();
  await expect(page).toHaveURL(/\/admin\/certificates$/);
  await page.clock.resume();

  await expect(
    page.getByRole("region", { name: "Templates" }).getByText("Forklift licence"),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/certificates$/);
});

test("a new certificate template opened while another is made keeps its own address", async ({
  page,
}) => {
  await page.goto("/admin/certificates");
  const templates = page.getByRole("region", { name: "Templates" });
  const add = page.getByRole("link", { name: "New template" }).first();
  const name = page.locator("#template-name");
  await add.click();
  await name.fill("Forklift licence");
  await page.getByRole("button", { name: "Open the mock data toolbar" }).click();
  await page.getByRole("radio", { name: "Slow" }).click();
  await page.getByRole("button", { name: "Close the mock data toolbar" }).click();

  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1_000);
  await page.getByRole("button", { name: "Create template" }).click();
  await page.clock.runFor(100);
  await expect(page.getByRole("button", { name: "Saving…" })).toBeVisible();
  await page.getByRole("main").getByRole("link", { name: "Certificates" }).click();
  await expect(templates).toBeVisible();
  await add.click();
  await expect(name).toHaveValue("Certificate of completion");
  await name.fill("First aid");
  // Long enough for the first to be made, and the list to be read again.
  await page.clock.runFor(6_000);
  await page.clock.resume();

  // The first one's address is not given to the form open now.
  await page.getByRole("button", { name: "Create template" }).click();
  await expect(page.getByRole("heading", { name: "First aid" })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/certificates\/templates\/(?!new$)[^/]+$/);
  await page.reload();
  await expect(name).toHaveValue("First aid");
});
