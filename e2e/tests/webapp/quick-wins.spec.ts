import { expect, freshData, signInAs, test } from "../fixtures";

/**
 * DECISIONS 217: an administrator assigns instructors, lists act on several
 * rows at once, and surveys are a kind of lesson.
 */

test.beforeEach(async ({ page }) => {
  await freshData(page);
});

test("an administrator decides who teaches a course", async ({ page }) => {
  await signInAs(page, "ADMIN");
  await page.goto("/admin/courses/crs_workplace-safety-essentials?view=settings");

  const instructors = page.getByRole("group", { name: "Instructors" });
  await expect(instructors.getByRole("checkbox").first()).toBeVisible();
  const before = await instructors.getByRole("checkbox", { checked: true }).count();

  await instructors.getByRole("checkbox", { checked: false }).first().click();
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();

  await page.reload();
  await expect(instructors.getByRole("checkbox", { checked: true })).toHaveCount(
    before + 1,
  );
});

test("several courses are archived at once", async ({ page }) => {
  await signInAs(page, "ADMIN");
  await page.goto("/admin/courses");

  for (const title of ["Workplace Safety Essentials", "Data Privacy Basics"]) {
    await page.getByRole("checkbox", { name: `Select ${title}` }).click();
  }
  await expect(page.getByText("2 selected")).toBeVisible();
  await page.getByRole("button", { name: "Archive", exact: true }).click();

  const question = page.getByRole("alertdialog", { name: "Archive 2 courses?" });
  await question.getByRole("button", { name: "Archive" }).click();
  await expect(question).toBeHidden();

  for (const title of ["Workplace Safety Essentials", "Data Privacy Basics"]) {
    await expect(page.getByRole("row", { name: new RegExp(title) })).toContainText(
      "Archived",
    );
  }
});

test("invitations go again to the people ticked who have not accepted", async ({
  page,
}) => {
  // DECISIONS 266.
  await signInAs(page, "ADMIN");
  await page.goto("/admin/users");

  // Somebody who has accepted has no invitation to send again.
  await page
    .getByRole("row")
    .filter({ hasText: "Active" })
    .first()
    .getByRole("checkbox")
    .click();
  await expect(page.getByText("1 selected")).toBeVisible();
  await expect(page.getByRole("button", { name: "Resend invites" })).toHaveCount(0);

  await page.goto("/admin/users?status=INVITED");
  const invited = page.getByRole("row").filter({ hasText: "Invited" });
  await expect(invited).toHaveCount(2);
  await page.getByRole("checkbox", { name: "Select all rows on this page" }).click();
  await page.getByRole("button", { name: "Resend invites" }).click();

  const question = page.getByRole("alertdialog", { name: "Send 2 invitations again?" });
  await question.getByRole("button", { name: "Send again" }).click();
  await expect(question).toBeHidden();

  await expect(page.getByRole("status").filter({ hasText: "2 people" })).toContainText(
    "New invitations are on their way",
  );
  for (const row of await invited.all()) {
    await expect(row.getByRole("button", { name: /^Sent to / })).toBeDisabled();
  }
});

test("a survey is added, answered by a learner, and its results read", async ({
  page,
}) => {
  await signInAs(page, "ADMIN");
  await page.goto("/admin/courses/crs_workplace-safety-essentials");

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Learning activities/ }).click();
  await page.getByRole("menuitem", { name: /^Survey/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "New survey" })).toBeVisible();
  // It starts with a question worth keeping.
  await expect(page.getByRole("textbox", { name: "Question" })).toHaveValue(
    "How useful was this course?",
  );

  await page.getByRole("radio", { name: "Results" }).click();
  await expect(page.getByText(/Nobody has answered yet/)).toBeVisible();
  const resultsUrl = page.url();

  // The seeded learner is on this course.
  await signInAs(page, "LEARNER");
  await page.goto("/courses/workplace-safety-essentials");
  await page.getByRole("link", { name: /New survey/ }).click();
  await page.getByRole("radio", { name: "4" }).check({ force: true });
  await page.getByRole("button", { name: "Send answers" }).click();
  await expect(page.getByText("Thank you — your answers are in")).toBeVisible();

  await signInAs(page, "ADMIN");
  await page.goto(resultsUrl);
  await expect(page.getByText(/^1$/).first()).toBeVisible();
  await expect(page.getByText("average, out of 5")).toBeVisible();
});
