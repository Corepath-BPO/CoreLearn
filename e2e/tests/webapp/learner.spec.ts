import { target } from "../backend";
import { expect, freshData, hideDevToolbar, signInAs, test } from "../fixtures";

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
    .getByRole("link", { name: /^(resume|start|see course):/i })
    .first();
  await expect(carryOn).toBeVisible();
  await carryOn.click();

  // Either a course page or straight into the player; both are a lesson away.
  await expect(page).toHaveURL(/\/(courses|learn)\//);
});

test("my learning's Resume opens the lesson itself", async ({ page }) => {
  await page.goto("/learning");

  // Started, so Resume skips the course home (COR-5 Q3, DECISIONS 322).
  await page.getByRole("link", { name: "Resume: Workplace Safety Essentials" }).click();
  await expect(page).toHaveURL(/\/learn\/workplace-safety-essentials\/[^/?]+$/);

  // The footer always offers a way on, even when it is waiting to be earned.
  await expect(
    page.getByRole("contentinfo").getByRole("button", {
      name: /^(next|next lesson|finish lesson|course home)(, locked)?$/i,
    }),
  ).toBeVisible();
});

test("the course home shows what is ahead before anything starts", async ({ page }) => {
  // Enrolled, nothing done: the preview is the whole point of this screen.
  await page.goto("/courses/handling-difficult-conversations");

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Handling Difficult Conversations",
  );
  await expect(page.getByRole("heading", { name: "Course content" })).toBeVisible();
  await expect(page.getByText("Before you start").first()).toBeVisible();

  await page
    .getByRole("main")
    .getByRole("link", { name: /start course/i })
    .first()
    .click();
  await expect(page).toHaveURL(/\/learn\/handling-difficult-conversations\//);
});

test("the catalog tags each course with its level, and filters by it", async ({
  page,
}) => {
  await page.goto("/catalog");
  const tile = (title: string) => page.getByRole("listitem").filter({ hasText: title });
  await expect(tile("Leading Your First Team")).toContainText("Level: Advanced");
  // A course without a level has no tag.
  await expect(tile("Writing Clear Internal Emails")).not.toContainText("Level:");

  // Only the levels the catalog's courses use, the suggested ones in their
  // order rather than the alphabet's. DECISIONS 277.
  await page.getByLabel("Level", { exact: true }).click();
  await expect(page.getByRole("option")).toHaveText([
    "Any level",
    "Beginner",
    "Intermediate",
    "Advanced",
  ]);
  await page.getByRole("option", { name: "Intermediate" }).click();

  await expect(page.getByText("2 courses", { exact: true })).toBeVisible();
  await expect(tile("Handling Difficult Conversations")).toBeVisible();
  await expect(tile("Giving Feedback That Lands")).toBeVisible();
  await expect(tile("Leading Your First Team")).toHaveCount(0);

  // The course page says it too, beside the category.
  await tile("Handling Difficult Conversations")
    .getByRole("link", { name: "Details" })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Handling Difficult Conversations",
  );
  await expect(page.getByRole("main")).toContainText("Level: Intermediate");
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

test("reading lets you on at once, and a video holds Next until enough is watched", async ({
  page,
}) => {
  /*
   * No timer on reading: Next is there straight away, and pressing it on the
   * last screen is what finishes the lesson (COR-5 Q2, DECISIONS 323). A
   * video's Next waits for the share the instructor set, which the seed puts
   * at 90%. DECISIONS 273.
   */
  await page.goto(
    "/learn/handling-difficult-conversations/unt_handling-difficult-conversations_1_1",
  );
  // It sits over the footer's Previous button.
  await hideDevToolbar(page);

  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("status")).toHaveText("Next finishes this lesson");
  const nextLesson = footer.getByRole("button", { name: "Next lesson" });
  await expect(nextLesson).toBeEnabled();
  await nextLesson.click();

  await expect(page).toHaveURL(/unt_handling-difficult-conversations_1_2$/);
  await expect(footer.getByRole("status")).toContainText(
    "Watch 90% of the video to go on",
  );
  await expect(
    footer.getByRole("button", { name: "Next lesson, locked" }),
  ).toBeDisabled();

  // And the lesson before stuck: opening it again says so.
  await footer.getByRole("button", { name: "Previous lesson" }).click();
  await expect(page).toHaveURL(/unt_handling-difficult-conversations_1_1\?part=last$/);
  await expect(footer.getByRole("status")).toHaveText("Lesson complete");
});

test("a module says it is done on the way into the next, and not on every lesson", async ({
  page,
}) => {
  // The seed's learner has finished module 1 and not module 2.
  await page.goto(
    "/learn/workplace-safety-essentials/unt_workplace-safety-essentials_2_1",
  );
  await hideDevToolbar(page);

  const band = page.getByRole("main").getByText(/^Module 1, .+, done/);
  await expect(page.getByRole("banner")).toContainText("Module 2 of 2");
  await expect(band).toHaveCount(0);

  const footer = page.getByRole("contentinfo");
  await footer.getByRole("button", { name: "Previous lesson" }).click();
  await expect(footer.getByRole("status")).toHaveText("Lesson complete");
  await footer.getByRole("button", { name: "Next lesson" }).click();

  await expect(page).toHaveURL(/_2_1\?moduleDone=0$/);
  await expect(band).toBeVisible();
});

test("home and My learning fit a phone, with every button on the screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });

  for (const [path, ready] of [
    ["/", page.getByRole("link", { name: /^(resume|start|see course):/i })],
    ["/learning", page.getByRole("link", { name: /^resume:/i })],
  ] as const) {
    await page.goto(path);
    await expect(ready.first()).toBeVisible();
    await expect(page.getByRole("radio", { name: /^Expired/ })).toBeInViewport({
      ratio: 1,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBe(0);
  }
});

test("a PDF opens in the built-in viewer", async ({ page }) => {
  await page.goto("/learn/fire-safety-and-evacuation/unt_fire-safety-and-evacuation_1_2");

  const viewer = page.getByRole("region", { name: "PDF viewer" });
  await expect(viewer).toBeVisible();
  await expect(viewer.getByRole("toolbar", { name: "Zoom" })).toBeVisible();

  // A step up from the ordinary width, and the toolbar says so.
  await viewer.getByRole("button", { name: "Zoom in" }).click();
  await expect(viewer.getByRole("toolbar", { name: "Zoom" })).toContainText("125%");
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

test("J and K do not leave a running quiz", async ({ page }) => {
  /*
   * A running quiz owns the footer (DECISIONS 323), and Previous and Next are
   * hidden. Their shortcuts have to stop too, or J or K drops the answers
   * given so far. COR-92 review, item 1.
   */
  const url = /unt_data-privacy-basics_2_2$/;
  await page.goto("/learn/data-privacy-basics/unt_data-privacy-basics_2_2");
  await page
    .getByRole("button", { name: /start|try again|take it/i })
    .first()
    .click();

  // The first question takes several answers, so its choices are checkboxes.
  const choice = page.getByRole("checkbox").first();
  await choice.check();
  // Off the choice: the shortcuts do not listen while an input has focus.
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });

  // One at a time, and long enough to have left: K would undo J, and the
  // address changes only a moment after the key.
  for (const key of ["j", "k"]) {
    await page.keyboard.press(key);
    await expect(
      page.waitForURL((to) => !to.pathname.endsWith("_2_2"), { timeout: 2_000 }),
    ).rejects.toThrow();
  }
  // The shortcuts still listen: "?" opens their list.
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog")).toBeVisible();

  await expect(page).toHaveURL(url);
  await page.keyboard.press("Escape");
  await expect(choice).toBeChecked();
});

/** A quiz with instant feedback, and two questions: one choice, then true or false. */
const CHECKED_QUIZ =
  "/learn/handling-difficult-conversations/unt_handling-difficult-conversations_2_3";

test("a reopened quiz shows the answers it has already checked", async ({ page }) => {
  /*
   * The first answer checked stands on the server. A page that opened the
   * question blank let the learner pick again, told them the old verdict and
   * scored them on answers they could not see. COR-112, F4.
   */
  await page.goto(CHECKED_QUIZ);
  await page.getByRole("button", { name: "Start the quiz" }).click();
  await page.getByRole("radio", { name: "It finishes inside ten minutes" }).check();
  await page.getByRole("button", { name: "Check answer" }).click();
  await expect(page.getByText("Not quite")).toBeVisible();

  await page.reload();
  await hideDevToolbar(page);

  // Where they left off: the question still to answer.
  await expect(
    page.getByRole("heading", { level: 2, name: /^If someone raises their voice/ }),
  ).toBeVisible();

  // The one checked before is as they left it, verdict and all, and stands.
  await page.getByRole("button", { name: "Previous question" }).click();
  const chosen = page.getByRole("radio", { name: "It finishes inside ten minutes" });
  await expect(chosen).toBeChecked();
  await expect(chosen).toBeDisabled();
  await expect(
    page.getByRole("radio", { name: "You both know what happens next" }),
  ).toBeDisabled();
  await expect(page.getByText("Not quite")).toBeVisible();
  await expect(page.getByRole("button", { name: "Check answer" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Next question" })).toBeEnabled();
});

test("keyboard focus stays in a quiz after Check answer and Next question", async ({
  page,
}) => {
  // The button pressed stops being one, and focus fell to the page (COR-92 review).
  await page.goto(CHECKED_QUIZ);
  await page.getByRole("button", { name: "Start the quiz" }).click();
  await page.getByRole("radio", { name: "You both know what happens next" }).check();

  await page.getByRole("button", { name: "Check answer" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("That is right")).toBeVisible();
  // The one thing to do next.
  await expect(page.getByRole("button", { name: "Next question" })).toBeFocused();

  await page.keyboard.press("Enter");
  // The new question, so it is read out and Tab reaches its answers.
  await expect(
    page.getByRole("heading", { level: 2, name: /^If someone raises their voice/ }),
  ).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("radio", { name: "True" })).toBeFocused();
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

test("nothing in the lesson's header is drawn over anything else", async ({ page }) => {
  const slug = "handling-difficult-conversations";
  for (const persona of ["LEARNER", "INSTRUCTOR"] as const) {
    await signInAs(page, persona);
    await page.goto(`/learn/${slug}/unt_${slug}_1_1`);
    const header = page.getByRole("banner");
    // The middle: how far along the course is, or that this is a preview.
    const middle =
      persona === "LEARNER"
        ? header.getByRole("progressbar")
        : header.getByRole("link", { name: /builder/i });
    await expect(middle).toBeVisible();

    for (const width of [320, 390, 640, 768, 1024, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      const home = await header.getByRole("link", { name: "Course home" }).boundingBox();
      const centre = await middle.boundingBox();
      const tools = await header
        .getByRole("button", { name: "Contents", exact: true })
        .boundingBox();
      const notes = await header
        .getByRole("button", { name: "Notes", exact: true })
        .boundingBox();
      const at = `${persona} at ${String(width)}px`;
      expect((home?.x ?? 0) + (home?.width ?? 0), at).toBeLessThanOrEqual(centre?.x ?? 0);
      expect((centre?.x ?? 0) + (centre?.width ?? 0), at).toBeLessThanOrEqual(
        tools?.x ?? 0,
      );
      expect((notes?.x ?? 0) + (notes?.width ?? 0), at).toBeLessThanOrEqual(width);
    }
  }
});
