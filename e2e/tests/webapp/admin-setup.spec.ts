import { expect, freshData, signInAs, test } from "../fixtures";

/**
 * What an administrator setting an organisation up meets first.
 *
 * Each of these was found by signing up a new organisation and trying to use
 * it: the account menu offered the learner's pages, a course could not be
 * created without a category that did not exist yet, nothing could award a
 * certificate, and the only administrator could deactivate themselves.
 */

test.beforeEach(async ({ page }) => {
  await freshData(page);
  await signInAs(page, "ADMIN");
});

test("the account menu in administration is the administrator's own", async ({
  page,
}) => {
  await page.goto("/admin");
  await page.getByRole("button", { name: /^Account menu for/ }).click();

  const menu = page.getByRole("menu");
  await expect(menu.getByRole("menuitem", { name: "Your preferences" })).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "Organisation settings" }),
  ).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  // The learner's pages, and a way into the area they are already in, are not.
  await expect(menu.getByRole("menuitem", { name: "Achievements" })).toHaveCount(0);
  await expect(menu.getByRole("menuitem", { name: "Switch to admin" })).toHaveCount(0);

  // And preferences open without leaving administration.
  await menu.getByRole("menuitem", { name: "Your preferences" }).click();
  await expect(page).toHaveURL(/\/admin\/preferences$/);
  await expect(page.getByRole("heading", { name: "Your preferences" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Switch view, now Admin" }),
  ).toBeVisible();
});

test("a course can be created in a category nobody has used yet", async ({ page }) => {
  await page.goto("/admin/courses");
  await page.getByRole("button", { name: "New course" }).first().click();

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Loading bay basics");
  await dialog.getByLabel("Category").fill("Warehouse");
  await dialog.getByRole("button", { name: "Create and plan the outline" }).click();

  // A new course opens on its outline; skipping it lands on the course home,
  // where what the course is gets changed. DECISIONS 276.
  await expect(page.getByRole("heading", { name: "Plan the outline" })).toBeVisible();
  await page.getByRole("button", { name: "Skip, I will add as I go" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Course home" }),
  ).toBeVisible();
  await expect(page.getByLabel("Title", { exact: true })).toHaveValue(
    "Loading bay basics",
  );
  await expect(page.getByLabel("Category")).toHaveValue("Warehouse");
});

test("a course's stage and level are kept, shown in the list, and filter it", async ({
  page,
}) => {
  await page.goto("/admin/courses");
  await page.getByRole("button", { name: "New course" }).first().click();

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Induction and Orientation");
  await dialog.getByLabel("Category").fill("Onboarding");
  await dialog.getByLabel("Stage").fill("Entry");
  await dialog.getByLabel("Level").fill("Probationary");
  await dialog.getByRole("button", { name: "Create and plan the outline" }).click();

  await expect(page.getByRole("heading", { name: "Plan the outline" })).toBeVisible();
  await page.getByRole("button", { name: /^Course home/ }).click();
  await expect(page.getByLabel("Stage")).toHaveValue("Entry");
  await expect(page.getByLabel("Level")).toHaveValue("Probationary");

  // Within the app, not page.goto: the mock's courses live in the page.
  await page.getByRole("link", { name: "All courses" }).click();
  // The list pages at ten, and a new course is not necessarily on the first.
  await page.getByPlaceholder("Search courses").fill("Induction");
  const row = page.getByRole("row", { name: /Induction and Orientation/ });
  await expect(row).toContainText("Entry");
  await expect(row).toContainText("Probationary");

  // Two of the seed's courses are at entry too; "Data Privacy Basics" is in
  // its first 30 days, so the filter leaves it out.
  await page.getByPlaceholder("Search courses").fill("");
  await page.getByLabel("Stage").click();
  await page.getByRole("option", { name: "Entry", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(3);
  await expect(row).toBeVisible();
  await expect(page.getByRole("link", { name: "New Hire Onboarding" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Data Privacy Basics" })).toHaveCount(0);
});

test("a certificate template is made, and a course awards it", async ({ page }) => {
  await page.goto("/admin/certificates");
  await page.getByRole("link", { name: "New template" }).click();

  await page.getByLabel("Name", { exact: true }).fill("Forklift licence");
  await page.getByRole("switch", { name: "Certificates from this expire" }).click();
  await page.getByLabel("Days until it expires").fill("365");
  await page.getByRole("radio", { name: "Classic" }).click();
  await page.getByRole("button", { name: "Add a signature" }).click();
  await page.getByLabel("Name", { exact: true }).nth(1).fill("Sam Rivera");
  await page.getByRole("button", { name: "Create template" }).click();
  await expect(page).toHaveURL(/\/admin\/certificates\/templates\/[^/]+$/);
  await expect(page.getByRole("heading", { name: "Forklift licence" })).toBeVisible();
  // What was chosen is what was kept.
  await expect(page.getByRole("radio", { name: "Classic" })).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(page.getByLabel("Name", { exact: true }).nth(1)).toHaveValue("Sam Rivera");

  await page.goto("/admin/certificates");
  const templates = page.getByRole("region", { name: "Templates" });
  await expect(templates.getByText("Forklift licence")).toBeVisible();
  await expect(templates.getByText("Lasts a year").first()).toBeVisible();

  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByLabel("Certificate").click();
  await page.getByRole("option", { name: /^Forklift licence/ }).click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByLabel("Certificate")).toContainText("Forklift licence");
});

test("deleting a module asks in a dialog, where it can be seen", async ({ page }) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await page.getByRole("button", { name: "Add a module" }).click();
  const added = page.getByRole("button", { name: /^Actions for Module \d+$/ }).last();
  const name = ((await added.getAttribute("aria-label")) ?? "").replace(
    "Actions for ",
    "",
  );

  await added.click();
  await page.getByRole("menuitem", { name: "Delete module" }).click();
  const dialog = page.getByRole("alertdialog", { name: `Delete “${name}”?` });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("It has no lessons");

  // Keeping it closes the question and leaves the module where it was.
  await dialog.getByRole("button", { name: "Keep it" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: `Actions for ${name}` })).toBeVisible();

  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Delete module" }).click();
  await dialog.getByRole("button", { name: "Delete module" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: `Actions for ${name}` })).toHaveCount(0);
});

test("an administrator cannot deactivate themselves", async ({ page }) => {
  await page.goto("/admin/users");
  await page.getByRole("button", { name: /^Account menu for/ }).click();
  const me = (
    (await page.getByRole("menu").getByRole("paragraph").last().textContent()) ?? ""
  ).trim();
  await page.keyboard.press("Escape");

  // Found by searching, because the list is paged and they may not be on page one.
  await page.getByPlaceholder("Search by name or email").fill(me);
  const myRow = page.getByRole("row").filter({ hasText: me });
  await expect(myRow).toHaveCount(1);
  await expect(myRow.getByRole("button", { name: "Deactivate" })).toHaveCount(0);

  // Everybody else can be.
  await page.getByPlaceholder("Search by name or email").fill("");
  await expect(page.getByRole("button", { name: "Deactivate" }).first()).toBeVisible();
});
