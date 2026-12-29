import { readFileSync } from "node:fs";

import type { Locator, Page } from "@playwright/test";

import { target } from "../backend";
import { expect, expectNoAxeViolations, freshData, signInAs, test } from "../fixtures";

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
 * The start screen of a lesson, for an axe scan of it alone. The lesson's
 * footer is left out: "Delete lesson" is `--destructive` as text, 4.37:1 on
 * the page, which is the design system's to settle and not this screen's.
 */
const START = '[aria-labelledby="lesson-start"]';

/**
 * The API's own sample documents (DECISIONS 303), so the browser imports
 * exactly what the API's tests describe.
 */
function sampleDocument(name: string, mimeType: string) {
  return {
    name,
    mimeType,
    buffer: readFileSync(
      new URL(`../../../apps/api/src/authoring/import/fixtures/${name}`, import.meta.url),
    ),
  };
}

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
 * DECISIONS 304: a lesson opens as soon as it is added, asking how to start
 * it. From scratch is an empty page and a bar of every kind of block; what is
 * picked first is the lesson's first part, not a type it is stuck with.
 */
test("a lesson opens asking how to start, and from scratch is built from the bar", async ({
  page,
}) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^CoreTalentCraft/ }).click();

  await expect(page.getByRole("heading", { level: 1, name: "New lesson" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^New lesson \(reading\)/i }),
  ).toHaveAttribute("aria-current", "true");

  const start = page.getByRole("region", {
    name: "How do you want to start this lesson?",
  });
  await expect(start.getByRole("button")).toHaveCount(3);
  await expectNoAxeViolations(page, START);
  await start.getByRole("button", { name: /^Start from scratch/ }).click();
  await expect(start).toBeHidden();

  // Nothing on the page, nothing to save, and every block in reach. The button
  // that was pressed has gone, so focus is on what replaced it (306).
  await expect(
    page.getByRole("heading", { name: "Nothing in this lesson yet" }),
  ).toBeFocused();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
  const bar = page.getByRole("toolbar", {
    name: "Add a block to the end of this lesson",
  });
  await expect(bar.getByRole("button")).toHaveCount(14);
  await expectNoAxeViolations(page, '[role="toolbar"]');

  await bar.getByRole("button", { name: /^Add video/ }).click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 1 · Video" }),
  ).toBeVisible();

  // Text and a question after it are one reading part, under the video.
  await bar.getByRole("button", { name: /^Add text/ }).click();
  await bar.getByRole("button", { name: /^Add question/ }).click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 2 · Reading" }),
  ).toBeVisible();
  await expect(
    page.getByRole("list", { name: "Blocks in part 2" }).getByRole("listitem"),
  ).toHaveCount(2);
  await expect(page.getByRole("heading", { level: 3, name: /^Part 3/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^New lesson \(video\)/i }),
  ).toBeVisible();
});

/**
 * The bar scrolls sideways, so it cuts off whatever is drawn outside it, and a
 * focus ring is drawn outside its button. This is the room the ring needs.
 */
async function expectFocusRingInside(bar: Locator) {
  await expect
    .poll(() =>
      bar.evaluate((element) => {
        const focused = document.activeElement;
        if (!focused || !element.contains(focused)) return "focus is not in the bar";
        const style = getComputedStyle(focused);
        const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
        const outer = element.getBoundingClientRect();
        const inner = focused.getBoundingClientRect();
        const cut = Object.entries({
          top: inner.top - outer.top,
          right: outer.right - inner.right,
          bottom: outer.bottom - inner.bottom,
          left: inner.left - outer.left,
        }).filter(([, room]) => room < ring - 0.5);
        return cut.map(([side]) => side).join(", ") || "whole";
      }),
    )
    .toBe("whole");
}

/**
 * DECISIONS 306: the bar is one Tab stop with arrow keys inside it, and on a
 * phone, where nothing can be hovered, each block's name is written out.
 */
test("the bar of blocks works by keyboard, and is named on a phone", async ({ page }) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^CoreTalentCraft/ }).click();
  await page.getByRole("button", { name: /^Start from scratch/ }).click();
  await expect(
    page.getByRole("heading", { name: "Nothing in this lesson yet" }),
  ).toBeFocused();

  const bar = page.getByRole("toolbar", {
    name: "Add a block to the end of this lesson",
  });
  const button = (name: RegExp) => bar.getByRole("button", { name });

  // One Tab from the heading to the bar, and one more out of it. The bar comes
  // before Delete, which is drawn above it.
  await page.keyboard.press("Tab");
  await expect(button(/^Add text/)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(button(/^Add list/)).toBeFocused();
  await page.keyboard.press("End");
  await expect(button(/^Add divider/)).toBeFocused();
  await expectFocusRingInside(bar);
  await page.keyboard.press("Home");
  await expect(button(/^Add text/)).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Delete lesson" })).toBeFocused();

  // Too narrow a bar for the names, so with a mouse they are tooltips; at a
  // phone's width they are written.
  const name = bar.getByText("Labelled graphic", { exact: true });
  const tooltip = page.locator('[data-slot="tooltip-content"]');
  await expect(name).toBeHidden();
  await button(/^Add text/).focus();
  await expect(tooltip).toContainText("Add text");
  await page.getByRole("button", { name: "Delete lesson" }).focus();
  await expect(tooltip).toHaveCount(0);
  await page.setViewportSize({ width: 375, height: 740 });
  await expect(name).toBeVisible();
  await expectNoAxeViolations(page, '[role="toolbar"]');

  // The name is already under the icon, so no tooltip says it again, as one
  // did above for the same button.
  await button(/^Add text/).focus();
  await expect(button(/^Add text/)).toBeFocused();
  await expect(tooltip).toHaveCount(0);

  // The last button is hard against the bar's edge once it has scrolled.
  await page.keyboard.press("End");
  await expect(button(/^Add divider/)).toBeFocused();
  await expectFocusRingInside(bar);
});

/** Where the bar of blocks is, and how its icons are laid out along it. */
async function layoutOf(bar: Locator) {
  return bar.evaluate((element) => {
    const dock = element.parentElement?.getBoundingClientRect() ?? new DOMRect();
    const icons = [...element.querySelectorAll("button svg")].map((icon) => {
      const box = icon.getBoundingClientRect();
      return { x: box.left + box.width / 2, y: box.top };
    });
    const row = icons.filter((icon) => icon.y === icons[0]?.y).map((icon) => icon.x);
    const steps = row.slice(1).map((x, index) => x - (row[index] ?? 0));
    return {
      fromBottom: Math.round(window.innerHeight - dock.bottom),
      rows: new Set(icons.map((icon) => icon.y)).size,
      // How far from evenly spaced, and how far off centre, in pixels.
      uneven: Math.round(Math.max(...steps) - Math.min(...steps)),
      offCentre: Math.round(
        Math.abs((row[0] ?? 0) - dock.left - (dock.right - (row.at(-1) ?? 0))),
      ),
      cutOff: element.scrollWidth > element.clientWidth,
    };
  });
}

/**
 * DECISIONS 311: the bar is on the window's bottom edge however short or long
 * the lesson is, its icons are centred and evenly spaced, and neither it nor
 * Save hides what is being worked on.
 */
test("the bar of blocks is docked, centred, and covers nothing", async ({ page }) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^CoreTalentCraft/ }).click();
  await page.getByRole("button", { name: /^Start from scratch/ }).click();
  const bar = page.getByRole("toolbar", {
    name: "Add a block to the end of this lesson",
  });
  const longestName = bar.getByText("Labelled graphic", { exact: true });
  const save = page.getByRole("button", { name: "Save", exact: true });

  const menu = page.getByRole("button", { name: "Menu", exact: true });

  // An empty lesson, on each size with a mouse: no block needs scrolling to.
  // The editor has the whole window, or what the reopened menu leaves of it.
  for (const { width, menuOpen, rows, named } of [
    { width: 1920, menuOpen: false, rows: 1, named: true },
    { width: 1440, menuOpen: false, rows: 1, named: true },
    { width: 1280, menuOpen: false, rows: 1, named: false },
    { width: 768, menuOpen: false, rows: 1, named: false },
    { width: 768, menuOpen: true, rows: 2, named: false },
    { width: 1280, menuOpen: true, rows: 1, named: false },
    { width: 1440, menuOpen: true, rows: 1, named: false },
    { width: 1920, menuOpen: true, rows: 1, named: true },
  ]) {
    await page.setViewportSize({ width, height: 900 });
    if ((await menu.getAttribute("aria-expanded")) !== String(menuOpen)) {
      await menu.click();
    }
    await expect
      .poll(() => layoutOf(bar), {
        message: `at ${String(width)}px, menu ${menuOpen ? "open" : "closed"}`,
      })
      .toEqual({ fromBottom: 0, rows, uneven: 0, offCentre: 0, cutOff: false });
    await expect(longestName).toBeVisible({ visible: named });
  }
  await menu.click();

  // On a short window too, Delete is clear of the bar before anything scrolls:
  // with the names in the bar, which make it taller, and without.
  const deleteLesson = page.getByRole("button", { name: "Delete lesson" });
  for (const { width, height, named } of [
    { width: 1920, height: 730, named: true },
    { width: 1280, height: 720, named: false },
  ]) {
    await page.setViewportSize({ width, height });
    await expect(longestName).toBeVisible({ visible: named });
    await expect
      .poll(async () => {
        const box = await deleteLesson.boundingBox();
        const dock = await bar.boundingBox();
        return (dock?.y ?? 0) - (box?.y ?? 0) - (box?.height ?? 0);
      })
      .toBeGreaterThanOrEqual(16);
  }

  // A long lesson: still there half way down and at the end, with Save.
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const kind of ["text", "question", "flashcards", "chart"]) {
    await bar.getByRole("button", { name: new RegExp(`^Add ${kind}`) }).click();
  }
  for (const share of [0.5, 1]) {
    await page.evaluate((part) => {
      window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * part);
    }, share);
    await expect.poll(async () => (await layoutOf(bar)).fromBottom).toBe(0);
    await expect(save).toBeInViewport({ ratio: 1 });
  }

  // The end of the lesson clears the bar.
  const dockTop = async () => (await bar.boundingBox())?.y ?? 0;
  const end = await deleteLesson.boundingBox();
  expect((end?.y ?? 0) + (end?.height ?? 0)).toBeLessThan(await dockTop());

  // Going up through the fields by keyboard, none is left under either edge.
  await deleteLesson.focus();
  const covered: string[] = [];
  for (let press = 0; press < 40; press += 1) {
    await page.keyboard.press("Shift+Tab");
    const hidden = await page.evaluate(() => {
      const focused = document.activeElement;
      const top = document.querySelector('[data-slot="lesson-actions"]');
      const dock = document.querySelector('[data-slot="block-dock"]');
      if (!focused || !top || !dock) return "nothing to measure";
      if (top.contains(focused) || dock.contains(focused)) return null;
      const box = focused.getBoundingClientRect();
      const room = dock.getBoundingClientRect().top - top.getBoundingClientRect().bottom;
      // The writing area is taller than most: its caret is what matters.
      if (box.height > room || focused.matches("[contenteditable]")) return null;
      return box.top < top.getBoundingClientRect().bottom - 1 ||
        box.bottom > dock.getBoundingClientRect().top + 1
        ? (focused.getAttribute("aria-label") ?? focused.textContent)
        : null;
    });
    if (hidden !== null) covered.push(hidden);
  }
  expect(covered).toEqual([]);
});

/** DECISIONS 306: the second menu used to open off the edge of a phone. */
test("the groups in Add open on the screen on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Standard content/ }).click();
  await expect(page.getByRole("menuitem", { name: /^Reading/ })).toBeInViewport({
    ratio: 1,
  });
});

/**
 * DECISIONS 306: text is an answer to how the lesson starts, even before a
 * word of it is written.
 */
test("a lesson started with text does not ask how to start again", async ({ page }) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^CoreTalentCraft/ }).click();
  await page.getByRole("button", { name: /^Start from scratch/ }).click();
  await page.getByRole("button", { name: /^Add text at the end/ }).click();
  await page
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("Words to come later");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();

  await lessonRow(page, "what a good briefing looks like").click();
  await expect(
    page.getByRole("heading", { level: 1, name: /what a good briefing looks like/i }),
  ).toBeVisible();
  await lessonRow(page, "words to come later").click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 1 · Reading" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "How do you want to start this lesson?" }),
  ).toHaveCount(0);
});

/**
 * DECISIONS 304: "Standard content" is a lesson that starts as one thing, and
 * opens on it. Nothing is asked: the menu was the question.
 */
test("a video picked from Add opens on its video, and a reading in its editor", async ({
  page,
}) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Standard content/ }).click();
  await page.getByRole("menuitem", { name: /^Video/ }).click();

  await expect(page.getByRole("heading", { level: 1, name: "New lesson" })).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 1 · Video" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "How do you want to start this lesson?" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /^New lesson \(video\)/i }),
  ).toHaveAttribute("aria-current", "true");

  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Standard content/ }).click();
  await page.getByRole("menuitem", { name: /^Reading/ }).click();

  await expect(
    page.getByRole("button", { name: /^New lesson \(reading\)/i }),
  ).toHaveAttribute("aria-current", "true");
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 1 · Reading" }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "How do you want to start this lesson?" }),
  ).toHaveCount(0);
});

/**
 * DECISIONS 304: a template is its blocks, put in the lesson to fill in. It
 * is a draft until Save, and the publish checklist asks for each block.
 */
test("a lesson started from a template has its blocks, and can be put back", async ({
  page,
}) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^CoreTalentCraft/ }).click();

  const start = page.getByRole("region", {
    name: "How do you want to start this lesson?",
  });
  await start.getByRole("button", { name: /^Use a template/ }).click();
  const templates = page.getByRole("region", { name: "Pick a template" });
  await expect(templates.getByRole("listitem")).toHaveCount(6);
  await expectNoAxeViolations(page, START);

  // Back is the two ways to start again.
  await templates.getByRole("button", { name: "Back" }).click();
  await start.getByRole("button", { name: /^Use a template/ }).click();

  await templates.getByRole("button", { name: /^Video with a check/ }).click();
  await expect(templates).toBeHidden();
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 2 · Video" }),
  ).toBeVisible();
  // Focus is on the first thing to fill in, not back at the top of the page.
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 1 · Reading" }),
  ).toBeFocused();
  await expect(
    page
      .getByRole("navigation", { name: "Parts, in the order learners see them" })
      .getByRole("button"),
  ).toHaveCount(3);
  await expect(page.getByText("Unsaved changes")).toBeVisible();

  // Discard is the lesson as it was: nobody has started it.
  await page.getByRole("button", { name: "Discard changes" }).click();
  await expect(start.getByRole("heading")).toBeFocused();

  await start.getByRole("button", { name: /^Use a template/ }).click();
  await templates.getByRole("button", { name: /^Words to learn/ }).click();
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await expect(page.getByText(/^Lesson · 1 part/)).toBeVisible();
});

/**
 * DECISIONS 305: a document already written is a third way to start. A PDF
 * becomes a lesson that shows it, on the demo as on the API. Like a template
 * it is a draft until Save, and a file that cannot be read is refused in a
 * sentence before anything is sent.
 */
test("a lesson started from a PDF shows it, and is a draft until it is saved", async ({
  page,
}) => {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^CoreTalentCraft/ }).click();

  const start = page.getByRole("region", {
    name: "How do you want to start this lesson?",
  });
  await start.getByRole("button", { name: /^Import from document/ }).click();
  const importing = page.getByRole("region", { name: "Import a document" });
  const chooser = importing.getByLabel("Choose a document to import");
  await expect(
    importing.getByText("A Word document (DOCX, up to 20MB) or a PDF (up to 50MB)."),
  ).toBeVisible();
  await expectNoAxeViolations(page, START);

  // Slides are not a document this reads, and it says what is.
  await chooser.setInputFiles({
    name: "slides.pptx",
    mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    buffer: Buffer.from("not empty"),
  });
  await expect(importing.getByRole("alert")).toHaveText(
    "A lesson can be started from DOCX or PDF files. Save the document as one of those and try again.",
  );
  await chooser.setInputFiles({
    name: "empty.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.alloc(0),
  });
  await expect(importing.getByRole("alert")).toHaveText("That file is empty.");

  // Back is the three ways to start again.
  await importing.getByRole("button", { name: "Back" }).click();
  await expect(start.getByRole("button")).toHaveCount(3);
  await start.getByRole("button", { name: /^Import from document/ }).click();

  await chooser.setInputFiles(sampleDocument("two-page-guide.pdf", "application/pdf"));
  await expect(importing).toBeHidden();
  // The import screen has gone, so focus is on what replaced it (306).
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 1 · PDF" }),
  ).toBeFocused();
  // Named from the file, since nobody had named the lesson.
  const title = page.getByRole("textbox", { name: "Title", exact: true });
  await expect(title).toHaveValue("two-page-guide");
  await expect(
    page.getByText('"two-page-guide.pdf" is in the lesson. Check it over, then save.'),
  ).toBeVisible();
  await expect(page.getByText("Unsaved changes")).toBeVisible();

  // Discard is the lesson as it was: nobody has started it.
  await page.getByRole("button", { name: "Discard changes" }).click();
  await expect(start).toBeVisible();
  await expect(title).toHaveValue("New lesson");

  // A title somebody typed is not replaced by the file's name.
  await title.fill("Evacuation plan");
  await start.getByRole("button", { name: /^Import from document/ }).click();
  await chooser.setInputFiles(sampleDocument("two-page-guide.pdf", "application/pdf"));
  await expect(title).toHaveValue("Evacuation plan");

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await expect(page.getByText(/is in the lesson\./)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /^Evacuation plan \(pdf\)/i }),
  ).toBeVisible();
});

/**
 * DECISIONS 305: a Word document's text is the lesson, a text block to each
 * of its sections, with what did not come across said in a sentence.
 */
test("a lesson started from a Word document has its text, a block to each section", async ({
  page,
}) => {
  test.skip(target !== "api", "Only the API reads a Word document.");

  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^CoreTalentCraft/ }).click();
  await page
    .getByRole("region", { name: "How do you want to start this lesson?" })
    .getByRole("button", { name: /^Import from document/ })
    .click();
  await page
    .getByRole("region", { name: "Import a document" })
    .getByLabel("Choose a document to import")
    .setInputFiles(
      sampleDocument(
        "staff-handbook.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ),
    );

  // The document's own Title, and its introduction and two Heading 1s.
  await expect(page.getByRole("textbox", { name: "Title", exact: true })).toHaveValue(
    "Staff handbook",
  );
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 1 · Reading" }),
  ).toBeVisible();
  // The list's own items: the document has a bulleted list, whose two items
  // are list items inside a block and not blocks.
  await expect(
    page.getByRole("list", { name: "Blocks in part 1" }).locator("> li"),
  ).toHaveCount(3);
  await expect(page.getByText("Safety is everyone's job.")).toBeVisible();
  await expect(
    page.getByText(
      '"staff-handbook.docx" is in the lesson. Its 1 picture was left out; add it as an image block. Its 1 table is now a line of text for each row. Check it over, then save.',
    ),
  ).toBeVisible();

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();
  await expect(lessonRow(page, "staff handbook")).toBeVisible();
});

/** DECISIONS 303, 305: the demo has no reader for Word, and says so. */
test("the demo says it cannot read a Word document into a lesson", async ({ page }) => {
  test.skip(target !== "mock", "The API reads Word documents.");

  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^CoreTalentCraft/ }).click();
  await page
    .getByRole("region", { name: "How do you want to start this lesson?" })
    .getByRole("button", { name: /^Import from document/ })
    .click();
  const importing = page.getByRole("region", { name: "Import a document" });
  await importing
    .getByLabel("Choose a document to import")
    .setInputFiles(
      sampleDocument(
        "staff-handbook.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ),
    );

  await expect(importing.getByRole("alert")).toHaveText(
    "The demo cannot read Word documents. Import a PDF here, or a Word document on a real organisation.",
  );
  // Still asking: nothing was put in the lesson.
  await expect(
    importing.getByRole("button", { name: "Choose a document", exact: true }),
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

  // An empty lesson asks how to start, once; a video is the first block picked.
  await page
    .getByRole("region", { name: "How do you want to start this lesson?" })
    .getByRole("button", { name: /^Start from scratch/ })
    .click();
  await page.getByRole("button", { name: /^Add video at the end/ }).click();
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
  await page.getByRole("menuitem", { name: /^CoreTalentCraft/ }).click();

  await expect(
    page.getByRole("alert").filter({ hasText: "The server did not respond" }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "New lesson" })).toHaveCount(
    0,
  );

  // A later add that works clears it, even though it is a different action.
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^More/ }).click();
  await page.getByRole("menuitem", { name: /^Module/ }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "The server did not respond" }),
  ).toHaveCount(0);
});
