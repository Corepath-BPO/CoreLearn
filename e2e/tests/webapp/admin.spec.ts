import { expect, test } from "@playwright/test";

import { freshData, signInAs } from "../fixtures";

/**
 * The admin side: building a course, enrolling people, and marking work.
 *
 * The enrolment test is here because that is the bug that got furthest — the
 * wizard reported how many people it would enrol and then enrolled nobody.
 */

test.beforeEach(async ({ page }) => {
  await freshData(page);
  await signInAs(page, "ADMIN");
});

test("a lesson can be renamed from the builder", async ({ page }) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");

  // The row and its actions menu both carry the lesson title, so the row is
  // picked by the rest of its name rather than by position.
  const lesson = page.getByRole("button", {
    name: /what a good briefing looks like reading/i,
  });
  await expect(lesson).toBeVisible();
  await lesson.click();

  const sheet = page.getByRole("dialog");
  const title = sheet.getByLabel("Title");
  await title.fill("What a good briefing sounds like");

  await sheet.getByRole("button", { name: "Save", exact: true }).click();
  await expect(sheet).toBeHidden();

  await expect(
    page.getByRole("button", { name: /what a good briefing sounds like reading/i }),
  ).toBeVisible();
});

/** M10: closing a sheet on unsaved edits asks rather than throwing them away. */
test("closing a half-edited lesson asks first", async ({ page }) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await page
    .getByRole("button", { name: /what a good briefing looks like reading/i })
    .click();

  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Title").fill("Something else entirely");

  await page.keyboard.press("Escape");
  await expect(sheet, "escape does not discard the edit").toBeVisible();
  await expect(sheet.getByText(/changes you have not saved/i)).toBeVisible();

  await sheet.getByRole("button", { name: /keep editing/i }).click();
  await expect(sheet.getByLabel("Title")).toHaveValue("Something else entirely");

  await sheet.getByRole("button", { name: /cancel/i }).click();
  await sheet.getByRole("button", { name: /throw them away/i }).click();
  await expect(sheet).toBeHidden();

  await expect(
    page.getByRole("button", { name: /what a good briefing looks like reading/i }),
  ).toBeVisible();
});

/**
 * The bug that got furthest: the wizard reported how many people it would
 * enrol and then enrolled nobody. So this checks the rows, not the dialog.
 */
test("enrolling people actually enrols them", async ({ page }) => {
  await page.goto("/admin/enrollments");
  await expect(page.locator("[aria-busy]")).toHaveCount(0, { timeout: 15_000 });

  await page
    .getByRole("button", { name: /enrol people|new enrolment/i })
    .first()
    .click();

  const wizard = page.getByRole("dialog");
  await expect(wizard.getByRole("heading", { name: /enrol people/i })).toBeVisible();

  const people = wizard.getByRole("group", { name: "People" });
  const courses = wizard.getByRole("group", { name: "Courses" });

  // Remember who and what, because the row is what has to show up afterwards.
  // Asserting on a row count instead would only prove the table got longer,
  // and it would be at the mercy of paging.
  const personRow = people.locator("label").first();
  const courseRow = courses.locator("label").first();
  // The first span is the name; a second one, where there is one, holds the
  // role or the count, neither of which appears in the table.
  const person = (await personRow.locator("span").first().innerText()).trim();
  const course = (await courseRow.locator("span").first().innerText()).trim();

  await personRow.getByRole("checkbox").click();
  await courseRow.getByRole("checkbox").click();

  const commit = wizard.getByRole("button", { name: /^enrol \d+$/i });
  await expect(commit).toBeEnabled();

  await commit.click();
  await expect(wizard).toBeHidden();

  // Found by searching rather than by scrolling: the table pages, and a new
  // enrolment does not have to land on the first one.
  await page.getByPlaceholder(/search by person or course/i).fill(person);

  const enrolled = page.getByRole("row").filter({ hasText: course });
  await expect(enrolled.first()).toBeVisible();
});

/** M10: a written quiz answer is marked in the same queue as an assignment. */
test("a written quiz answer can be marked", async ({ page }) => {
  await page.goto("/admin/grading");

  const answer = page.getByRole("button", { name: /written answer/i }).first();
  await expect(answer).toBeVisible();
  await answer.click();

  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name: /mark this answer/i })).toBeVisible();

  const give = sheet.getByRole("button", { name: /give it the mark/i });
  await expect(give, "a mark needs both a number and a reason").toBeDisabled();

  await sheet.getByLabel("Points").fill("7");
  await sheet
    .getByLabel("Why")
    .fill("A real example, and you say what would have to change first.");
  await expect(give).toBeEnabled();

  await give.click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: /written answer/i })).toHaveCount(1);
});
