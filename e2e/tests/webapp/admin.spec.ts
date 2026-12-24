import type { Page } from "@playwright/test";

import { target } from "../backend";
import { expect, freshData, signInAs, test } from "../fixtures";

/** The name off a picker row, without depending on which element holds it. */
function firstLine(text: string): string {
  return text.split(/\r?\n/)[0]?.trim() ?? "";
}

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

/**
 * A lesson's row in the outline. The row and its actions menu both carry the
 * lesson title, so the row is picked by the type that follows the title in its
 * name rather than by position.
 */
function lessonRow(page: Page, title: string) {
  return page.getByRole("button", { name: new RegExp(`^${title} \\(reading\\)`, "i") });
}

test("a lesson can be renamed from the builder", async ({ page }) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");

  const lesson = lessonRow(page, "what a good briefing looks like");
  await expect(lesson).toBeVisible();
  await lesson.click();

  // It opens beside the outline, and the address says which lesson it is.
  await expect(
    page.getByRole("heading", { level: 1, name: "What a good briefing looks like" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\?lesson=/);
  await expect(lesson).toHaveAttribute("aria-current", "true");

  await page
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("What a good briefing sounds like");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();

  await expect(lessonRow(page, "what a good briefing sounds like")).toBeVisible();

  // A refresh opens the same lesson again.
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 1, name: "What a good briefing sounds like" }),
  ).toBeVisible();
});

/** M10, then decision 211: leaving a half-edited lesson asks rather than throwing it away. */
test("leaving a half-edited lesson asks first", async ({ page }) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await lessonRow(page, "what a good briefing looks like").click();
  await page
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("Something else entirely");

  await page.getByRole("button", { name: /^Course home/ }).click();
  const question = page.getByRole("alertdialog", { name: "Save your changes first?" });
  await expect(question).toBeVisible();

  // Keeping on leaves the lesson open with the edit in it.
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(question).toBeHidden();
  await expect(page.getByRole("textbox", { name: "Title", exact: true })).toHaveValue(
    "Something else entirely",
  );

  await page.getByRole("button", { name: /^Course home/ }).click();
  await question.getByRole("button", { name: "Throw them away" }).click();
  await expect(question).toBeHidden();
  await expect(
    page.getByText(/to fix before publishing|worth fixing|ready to publish/i),
  ).toBeVisible();

  await expect(lessonRow(page, "what a good briefing looks like")).toBeVisible();
});

test("saving from the question carries on to where you were going", async ({ page }) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await lessonRow(page, "what a good briefing looks like").click();
  await page
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("Briefings, done well");

  await page.getByRole("button", { name: "Settings", exact: true }).click();
  const question = page.getByRole("alertdialog", { name: "Save your changes first?" });
  await question.getByRole("button", { name: "Save them" }).click();

  await expect(question).toBeHidden();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await expect(lessonRow(page, "briefings, done well")).toBeVisible();
});

/**
 * DECISIONS 276: a lesson is one kind on the Add menu, and opens asking what
 * it starts with. Picking is the first part, not a type it is stuck with.
 */
test("a lesson opens as soon as it is added, asking what it starts with", async ({
  page,
}) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Lesson/ }).click();

  await expect(page.getByRole("heading", { level: 1, name: "New lesson" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^New lesson \(reading\)/i }),
  ).toHaveAttribute("aria-current", "true");

  const starter = page.getByRole("region", { name: "What does this lesson start with?" });
  await starter.getByRole("button", { name: /^Video/ }).click();
  await expect(starter).toBeHidden();
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 1 · Video" }),
  ).toBeVisible();
});

/**
 * DECISIONS 276: a new course is planned in one list and built in one go, and
 * a lesson is put together a part at a time — each part a screen learners
 * page through, with how much of a video has to be watched on the part.
 */
test("a course is planned in one list, then a lesson built part by part", async ({
  page,
}) => {
  await page.goto("/admin/courses");
  await page.getByRole("button", { name: "New course" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Forklift refresher");
  await dialog.getByLabel("Category").fill("Warehouse");
  await dialog.getByRole("button", { name: "Create and plan the outline" }).click();

  await expect(
    page.getByRole("heading", { level: 1, name: "Plan the outline" }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Module 1", exact: true })
    .fill("Before you drive");
  await page.getByRole("textbox", { name: "Lesson 1 title" }).fill("Daily checks");
  // Enter is the next line, the way a list is typed.
  await page.keyboard.press("Enter");
  await expect(page.getByRole("textbox", { name: "Lesson 2 title" })).toBeFocused();
  await page.keyboard.type("Check yourself");
  await page.getByRole("combobox", { name: "What lesson 2 is" }).click();
  await page.getByRole("option", { name: "Quiz" }).click();
  await expect(page.getByText("1 module, 1 lesson and 1 quiz.")).toBeVisible();

  await page.getByRole("button", { name: "Build 2 lessons and open the first" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Daily checks" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Check yourself \(quiz\)/i }),
  ).toBeVisible();

  // An empty lesson asks what it starts with, once.
  await page
    .getByRole("region", { name: "What does this lesson start with?" })
    .getByRole("button", { name: /^Video/ })
    .click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 1 · Video" }),
  ).toBeVisible();

  // How much has to be watched is on the part, in the learner's words.
  const share = page.getByRole("button", { name: "Next opens at 90% watched" });
  await expect(share).toBeVisible();
  await expect(page.getByText("Watch 90% of the video to go on.")).toBeVisible();
  await share.click();
  await page.getByRole("radio", { name: /^Straight away/ }).click();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "Next opens straight away" }),
  ).toBeVisible();
  await expect(page.getByText("Next works straight away.")).toBeVisible();

  // A reading part after it, then split in two.
  await page.getByRole("button", { name: "New part", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Reading/ }).click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 2 · Reading" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add list to part 2" }).click();
  await page.getByRole("button", { name: "Split here: the rest becomes part 3" }).click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 3 · Reading" }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Parts, in the order learners see them" })
      .getByRole("button"),
  ).toHaveCount(3);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();

  // The parts are what was stored, not only what was on the screen. Left and
  // opened again in the app, not reloaded: the mock's new course lives in
  // the page. Its first part is a video now, so that is what it is listed as.
  await page.getByRole("button", { name: /^Course home/ }).click();
  await page.getByRole("button", { name: /^Daily checks \(video\)/i }).click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 3 · Reading" }),
  ).toBeVisible();
  await expect(page.getByText(/^Lesson · 3 parts/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Next opens straight away" }),
  ).toBeVisible();
});

/** Decision 215: a course nobody has been enrolled on can be deleted. */
test("a course nobody has taken can be deleted from the list", async ({ page }) => {
  await page.goto("/admin/courses");
  await page.getByRole("button", { name: "New course" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Throwaway draft");
  await dialog.getByLabel("Category").fill("Compliance");
  await dialog.getByRole("button", { name: "Create and plan the outline" }).click();
  await expect(page.getByRole("heading", { name: "Plan the outline" })).toBeVisible();

  await page.getByRole("link", { name: "All courses" }).click();
  // The list pages at ten, and a new course is not necessarily on the first.
  await page.getByPlaceholder("Search courses").fill("Throwaway");
  await page.getByRole("button", { name: "Actions for Throwaway draft" }).click();
  await page.getByRole("menuitem", { name: "Delete course" }).click();

  const question = page.getByRole("alertdialog", { name: "Delete “Throwaway draft”?" });
  await expect(question).toContainText("This cannot be undone.");
  await question.getByRole("button", { name: "Delete course" }).click();

  await expect(question).toBeHidden();
  await expect(page.getByRole("link", { name: "Throwaway draft" })).toHaveCount(0);
});

/** One people are on is archived instead, and Restore puts it back. */
test("a course people are on is archived instead, and can be restored", async ({
  page,
}) => {
  const title = "Workplace Safety Essentials";
  const row = page.getByRole("row", { name: new RegExp(title) });
  await page.goto("/admin/courses");

  await page.getByRole("button", { name: `Actions for ${title}` }).click();
  await page.getByRole("menuitem", { name: "Delete course" }).click();
  const refusal = page.getByRole("alertdialog", { name: `“${title}” cannot be deleted` });
  await expect(refusal).toContainText("Archive it instead");
  await refusal.getByRole("button", { name: "Archive instead" }).click();
  await expect(refusal).toBeHidden();
  await expect(row).toContainText("Archived");

  await page.getByRole("button", { name: `Actions for ${title}` }).click();
  await page.getByRole("menuitem", { name: "Restore" }).click();
  const restore = page.getByRole("alertdialog", { name: `Restore “${title}”?` });
  await restore.getByRole("button", { name: "Restore course" }).click();
  await expect(restore).toBeHidden();
  await expect(row).toContainText("Published");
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
  const courseRow = courses.locator("label").first();
  /*
   * The label's first line, not its first span.
   *
   * The row renders a name and, under it, the role or the category — but the
   * first span is not reliably the name: against the real API it came back
   * empty, so the test compared "" to the table and reported that nobody was
   * available when it had in fact found somebody. Reading the rendered text
   * and taking the first line asks the same question without depending on
   * which element the name landed in.
   */
  const course = firstLine(await courseRow.innerText());
  await courseRow.getByRole("checkbox").click();

  /*
   * Matched on the word, not on "Enrol <n>".
   *
   * The button reads plain "Enrol" until a preview has come back, and
   * "Enrol 3" afterwards — so a locator that insists on the number resolves
   * to nothing in between, and every assertion against it fails for the
   * wrong reason.
   */
  const commit = wizard.getByRole("button", { name: /^enrol\b/i });

  /*
   * Finds somebody who is not already on that course, rather than assuming
   * the first person in the list is not.
   *
   * "Enrol 0", disabled, is the correct answer when everybody selected is
   * already enrolled — the wizard is telling the truth. Which person that is
   * depends on the order the list comes back in, and the mock and the API
   * sort differently, so picking the first one worked against one and not the
   * other. This asks the screen instead of guessing.
   */
  let person = "";

  for (const personRow of await people.locator("label").all()) {
    const checkbox = personRow.getByRole("checkbox");
    await checkbox.click();

    /*
     * Waited for, not read immediately. The count comes from a request — the
     * wizard asks the server how many of these would be new — so the button
     * carries the previous answer, or no number at all, for a moment after
     * the click.
     */
    await expect(commit).toHaveText(/^Enrol \d+$/, { timeout: 10_000 });

    if (/^Enrol [1-9]/.test((await commit.innerText()).trim())) {
      person = firstLine(await personRow.innerText());
      break;
    }

    // Already on it. Put them back and try the next.
    await checkbox.click();
  }

  expect(person, "nobody in the list was free to enrol on that course").not.toBe("");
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

/**
 * M17: the dashboard's marking card counts what the grading screen lists.
 *
 * It used to count assignments only, so it read 3 above a queue of 5 — on the
 * mock, which had never learned about written answers, and on the API, which
 * counted the attempts they came in rather than the answers.
 */
test("the marking card counts what the grading screen lists", async ({ page }) => {
  await page.goto("/admin");

  const card = page.getByRole("listitem").filter({ hasText: /pieces? of work to mark/i });
  await expect(card).toBeVisible();
  const onCard = Number((await card.locator("p").first().innerText()).trim());

  await card.getByRole("link", { name: /start marking/i }).click();
  await expect(page).toHaveURL(/\/admin\/grading$/);

  await expect(page.getByText(/^\d+ waiting$/)).toBeVisible();
  const waiting = Number(
    (await page.getByText(/^\d+ waiting$/).innerText()).split(" ")[0],
  );

  expect(onCard).toBeGreaterThan(0);
  expect(onCard).toBe(waiting);
});

/**
 * The other four cards link to filtered lists, and the lists used to ignore
 * the filter: "10 enrolments overdue → See who" opened every enrolment, on a
 * screen that had no status filter at all. Each card's number should be the
 * number of rows its link opens, with the filter showing what was applied.
 */
const FILTERED_CARDS = [
  {
    card: /enrolments? overdue/i,
    url: /\/admin\/enrollments\?status=OVERDUE$/,
    filter: "Status",
    shows: "Overdue",
  },
  {
    card: /courses? still (a )?drafts?/i,
    url: /\/admin\/courses\?status=DRAFT$/,
    filter: "Status",
    shows: "Draft",
  },
  {
    card: /certificates? expiring soon/i,
    url: /\/admin\/certificates\?state=expiring$/,
    filter: "Expiry",
    shows: "Expiring soon",
  },
  {
    card: /invitations? unanswered/i,
    url: /\/admin\/users\?status=INVITED$/,
    filter: "Status",
    shows: "Invited",
  },
] as const;

for (const { card: label, url, filter, shows } of FILTERED_CARDS) {
  test(`the card for ${label.source} opens the rows it counts`, async ({ page }) => {
    await page.goto("/admin");

    const card = page.getByRole("listitem").filter({ hasText: label });
    await expect(card).toBeVisible();
    const onCard = Number((await card.locator("p").first().innerText()).trim());
    expect(onCard, "the seed should give every card something to count").toBeGreaterThan(
      0,
    );

    await card.getByRole("link").click();
    await expect(page).toHaveURL(url);

    await expect(page.getByRole("combobox", { name: filter })).toHaveText(shows);
    await expect(page.locator("tbody tr")).toHaveCount(onCard);
  });
}

/** COR-29 F05: a failed add said nothing; the button just read "Add" again. */
test("adding a lesson that fails says so beside the Add button", async ({ page }) => {
  test.skip(target !== "mock", "Failing one request on purpose is the mock's switch.");
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await expect(page.getByRole("button", { name: "Add", exact: true })).toBeVisible({
    timeout: 15_000,
  });

  await page.getByRole("button", { name: "Open the mock data toolbar" }).click();
  await page.getByRole("button", { name: "Fail next request" }).click();
  await page.getByRole("button", { name: "Close the mock data toolbar" }).click();

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Lesson/ }).click();

  await expect(
    page.getByRole("alert").filter({ hasText: "The server did not respond" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "New lesson" })).toHaveCount(
    0,
  );

  // A later add that works clears it, even though it is a different action.
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Module/ }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "The server did not respond" }),
  ).toHaveCount(0);
});
