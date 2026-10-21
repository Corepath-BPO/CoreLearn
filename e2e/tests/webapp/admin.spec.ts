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
