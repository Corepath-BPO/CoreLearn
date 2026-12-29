import type { Page } from "@playwright/test";

import {
  expect,
  expectNoAxeViolations,
  freshData,
  hideDevToolbar,
  signInAs,
  test,
} from "../fixtures";

/** DECISIONS 313: an administrator changes a person's role, and what is refused says why. */

test.beforeEach(async ({ page }) => {
  await freshData(page);
  await signInAs(page, "ADMIN");
});

const roleOf = (page: Page) => page.getByRole("region", { name: "Role" });

/** Opens the first person in the list with this role, and says who they are. */
async function openSomebody(page: Page, role: string): Promise<string> {
  await page.goto("/admin/users");
  const row = page.getByRole("row").filter({
    has: page.getByRole("cell", { name: role, exact: true }),
  });
  await row.first().getByRole("link").first().click();
  await expect(roleOf(page)).toContainText(role === "Admin" ? "Administrator" : role);
  return (await page.getByRole("heading", { level: 1 }).textContent()) ?? "";
}

async function choose(page: Page, role: string, confirm: string) {
  await roleOf(page).getByRole("button", { name: "Change role" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: new RegExp(`^${role}`) }).check();
  await dialog.getByRole("button", { name: confirm }).click();
  await expect(dialog).toBeHidden();
}

test("an instructor is made an administrator, and then given the organisation", async ({
  page,
}) => {
  const name = await openSomebody(page, "Instructor");
  await choose(page, "Administrator", "Make them an administrator");
  await expect(roleOf(page)).toContainText("Administrator");

  await page.goto("/admin");
  await expect(
    page.getByText(`changed ${name} from instructor to administrator`),
  ).toBeVisible();

  await page.goto("/admin/settings");
  const owner = page.locator("#owner");
  await owner.getByRole("button", { name: "Hand over ownership" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("New owner").click();
  await page.getByRole("option", { name }).click();
  await dialog.getByRole("button", { name: "Hand over" }).click();
  await expect(dialog).toBeHidden();
  await expect(owner).toContainText(name);

  // The owner's role is nobody's to change now, nor another administrator's.
  await openSomebody(page, "Admin");
  await expect(page.getByRole("button", { name: "Change role" })).toHaveCount(0);
});

test("the dialog says what they gain or lose, by keyboard, with nothing changed until confirmed", async ({
  page,
}) => {
  await openSomebody(page, "Instructor");
  await hideDevToolbar(page);
  const button = roleOf(page).getByRole("button", { name: "Change role" });
  await button.focus();
  await page.keyboard.press("Enter");

  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("radio", { name: /^Instructor/ })).toBeFocused();
  await expect(dialog.getByRole("button", { name: "Choose a new role" })).toBeDisabled();

  await page.keyboard.press("ArrowUp");
  await expect(dialog.getByRole("radio", { name: /^Learner/ })).toBeChecked();
  await expect(dialog.getByRole("status")).toContainText("This applies straight away");
  await expect(dialog.getByRole("status")).toContainText("courses they teach stay");
  await expectNoAxeViolations(page);

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
  await expect(roleOf(page)).toContainText("Instructor");
});

test("your own role, as the owner, is explained and not offered", async ({ page }) => {
  await page.goto("/admin/users");
  const mine = page.getByRole("row").filter({ hasText: "Owner" });
  await mine.getByRole("link").first().click();

  await expect(roleOf(page)).toContainText("You own this organisation");
  await expect(roleOf(page).getByRole("button")).toHaveCount(0);
  await roleOf(page).getByRole("link", { name: "hand over ownership" }).click();
  await expect(page).toHaveURL(/\/admin\/settings#owner$/);
});

test("a course keeps a teacher made a learner, shown as one, and takes another", async ({
  page,
}) => {
  const settings = "/admin/courses/crs_workplace-safety-essentials?view=settings";
  await page.goto(settings);
  const instructors = page.getByRole("group", { name: "Instructors" });
  const teaching = instructors.getByRole("checkbox", { checked: true });
  await expect(teaching).toHaveCount(1);
  const row = instructors.getByRole("listitem").filter({
    has: page.getByRole("checkbox", { checked: true }),
  });
  const email = (await row.getByText("@").textContent()) ?? "";

  await page.goto("/admin/users");
  await page.getByPlaceholder("Search by name or email").fill(email);
  await page
    .getByRole("row")
    .filter({ hasText: email })
    .getByRole("link")
    .first()
    .click();
  await choose(page, "Learner", "Make them a learner");

  await page.goto(settings);
  await expect(row).toContainText("A learner now, so they cannot teach it");
  await instructors.getByRole("checkbox", { checked: false }).first().click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await expect(teaching).toHaveCount(2);
});
