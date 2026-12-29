import type { Page } from "@playwright/test";

import { expect, expectNoAxeViolations, freshData, signInAs, test } from "../fixtures";

/**
 * COR-84: the course editor has the whole window. DECISIONS 314.
 *
 * The app's sidebar is out of the way whenever an editor opens, comes back with
 * Menu, and is as the person left it everywhere else. What must never happen is
 * the editor writing to the stored choice, so most of these read it.
 */

const COLLAPSED = "corelearn.admin.sidebar.collapsed";
const SAFETY = "/admin/courses/crs_workplace-safety-essentials";

const sidebar = (page: Page) => page.locator("#app-sidebar");
const menuButton = (page: Page) =>
  page.getByRole("button", { name: "Menu", exact: true });
const storedChoice = (page: Page) =>
  page.evaluate((key) => window.localStorage.getItem(key), COLLAPSED);

async function expectFullScreen(page: Page) {
  await expect(page.getByRole("complementary", { name: /Course outline/ })).toBeVisible();
  await expect(sidebar(page)).toBeHidden();
  await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false");
  // The page starts at the window's left edge.
  expect((await page.getByRole("banner").boundingBox())?.x).toBe(0);
}

test.beforeEach(async ({ page }) => {
  await freshData(page);
  await signInAs(page, "ADMIN");
});

for (const { choice, width } of [
  { choice: null, width: 240 },
  { choice: "true", width: 64 },
]) {
  const was = choice === null ? "expanded" : "collapsed";

  test(`opening a course hides the sidebar, and leaving brings it back ${was}`, async ({
    page,
  }) => {
    await page.goto("/admin/courses");
    if (choice !== null) {
      await page.evaluate(
        ([key, value]) => {
          window.localStorage.setItem(key, value);
        },
        [COLLAPSED, choice] as const,
      );
      await page.reload();
    }
    await expect(sidebar(page)).toHaveCSS("width", `${String(width)}px`);
    // The list, like every page but the editor, has no Menu button.
    await expect(menuButton(page)).toHaveCount(0);

    await page.getByRole("link", { name: "New Hire Onboarding" }).click();
    await expectFullScreen(page);

    // Opened and closed again: neither is a choice about the other pages.
    await menuButton(page).click();
    await expect(sidebar(page)).toHaveCSS("width", `${String(width)}px`);
    await menuButton(page).click();
    await expect(sidebar(page)).toBeHidden();

    await page.getByRole("link", { name: "All courses" }).click();
    await expect(page).toHaveURL(/\/admin\/courses$/);
    await expect(sidebar(page)).toHaveCSS("width", `${String(width)}px`);
    expect(await storedChoice(page)).toBe(choice);
  });
}

test("a new course opens full screen", async ({ page }) => {
  await page.goto("/admin/courses");
  await page.getByRole("button", { name: "New course" }).first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Title").fill("Loading bay basics");
  await dialog.getByLabel("Category").fill("Warehouse");
  await dialog.getByRole("button", { name: "Create and plan the outline" }).click();

  await expect(page.getByRole("heading", { name: "Plan the outline" })).toBeVisible();
  await expectFullScreen(page);
  expect(await storedChoice(page)).toBeNull();
});

test("a direct link or a refresh never shows the sidebar first", async ({ page }) => {
  // Looks on every frame from the first, since a flash is over long before an
  // assertion could catch it.
  await page.addInitScript(() => {
    const seen = window as unknown as { frames: number; sidebarFrames: number };
    seen.frames = 0;
    seen.sidebarFrames = 0;
    const look = () => {
      const element = document.getElementById("app-sidebar");
      if (element) seen.frames += 1;
      if (element && element.offsetWidth > 0) seen.sidebarFrames += 1;
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  const frames = () =>
    page.evaluate(() => {
      const seen = window as unknown as { frames: number; sidebarFrames: number };
      return { looked: seen.frames > 0, withSidebar: seen.sidebarFrames };
    });

  await page.goto(SAFETY);
  await expectFullScreen(page);
  expect(await frames()).toEqual({ looked: true, withSidebar: 0 });

  await page.reload();
  await expectFullScreen(page);
  expect(await frames()).toEqual({ looked: true, withSidebar: 0 });
});

test("the menu, once opened, stays for that course and not the next", async ({
  page,
}) => {
  await page.goto("/admin/courses");
  await page.getByRole("link", { name: "Workplace Safety Essentials" }).click();
  await expectFullScreen(page);
  await menuButton(page).click();
  await expect(sidebar(page)).toBeVisible();

  // From lesson to lesson, and to the course's other pages.
  const outline = page.getByRole("complementary", { name: /Course outline/ });
  for (const lesson of [
    "What a good briefing looks like",
    "Spotting hazards on your shift",
  ]) {
    await outline.getByRole("button", { name: new RegExp(`^${lesson}`, "i") }).click();
    await expect(page.getByRole("heading", { level: 1, name: lesson })).toBeVisible();
    await expect(sidebar(page)).toBeVisible();
  }
  await outline.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await expect(sidebar(page)).toBeVisible();

  // Another course starts full screen, and so does this one opened again.
  await page.getByRole("link", { name: "All courses" }).click();
  await page.getByRole("link", { name: "New Hire Onboarding" }).click();
  await expectFullScreen(page);
  await page.getByRole("link", { name: "All courses" }).click();
  await page.getByRole("link", { name: "Workplace Safety Essentials" }).click();
  await expectFullScreen(page);
});

test("the hidden menu is out of a keyboard's reach, and opening it keeps focus", async ({
  page,
}) => {
  await page.goto(SAFETY);
  await expectFullScreen(page);

  // From the top of the page, the first stop is Menu, not a hidden link.
  await page.keyboard.press("Tab");
  await expect(menuButton(page)).toBeFocused();

  await page.keyboard.press("Enter");
  await expect(menuButton(page)).toHaveAttribute("aria-expanded", "true");
  await expect(menuButton(page)).toBeFocused();
  await expect(
    page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Users" }),
  ).toBeVisible();
  await expectNoAxeViolations(page);

  await page.keyboard.press("Enter");
  await expect(menuButton(page)).toHaveAttribute("aria-expanded", "false");
  await expect(menuButton(page)).toBeFocused();
  await expectNoAxeViolations(page);
});

test("the menu asks about unsaved changes before it leaves", async ({ page }) => {
  await page.goto(SAFETY);
  await expectFullScreen(page);
  const title = page.getByLabel("Title", { exact: true });
  await title.fill("Safety, revised");

  await menuButton(page).click();
  const users = sidebar(page).getByRole("link", { name: "Users" });
  await users.click();
  const question = page.getByRole("alertdialog", { name: "Save your changes first?" });
  await question.getByRole("button", { name: "Keep editing" }).click();
  await expect(question).toBeHidden();
  await expect(title).toHaveValue("Safety, revised");
  await expect(users).toBeFocused();

  await users.click();
  await question.getByRole("button", { name: "Save them" }).click();
  await expect(page).toHaveURL(/\/admin\/users$/);
  await sidebar(page).getByRole("link", { name: "Courses", exact: true }).click();
  await page.getByRole("link", { name: "Safety, revised" }).click();
  await expectFullScreen(page);

  await title.fill("Not kept");
  await page.getByRole("link", { name: "All courses" }).click();
  await question.getByRole("button", { name: "Throw them away" }).click();
  await expect(page).toHaveURL(/\/admin\/courses$/);
  await expect(page.getByRole("link", { name: "Safety, revised" })).toBeVisible();
});

test("an instructor's editor is full screen too", async ({ page }) => {
  await signInAs(page, "INSTRUCTOR");
  await page.goto("/teach/courses");
  await expect(sidebar(page)).toBeVisible();
  await page.getByRole("link", { name: "New Hire Onboarding" }).click();
  await expect(page).toHaveURL(/\/teach\/courses\/[^/?]+/);
  await expectFullScreen(page);
});

test("a phone keeps its menu drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(SAFETY);
  await expect(
    page.getByRole("heading", { level: 1, name: "Course home" }),
  ).toBeVisible();
  await expect(menuButton(page)).toBeHidden();
  await page.getByRole("button", { name: "Open the navigation" }).click();
  await expect(
    page.getByRole("navigation", { name: "Admin" }).getByRole("link", { name: "Users" }),
  ).toBeVisible();
});

test("the top bar fits beside the menu on a small tablet", async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await page.goto(SAFETY);
  await expectFullScreen(page);
  await menuButton(page).click();
  await expect(sidebar(page)).toBeVisible();
  await expect(page.getByRole("button", { name: /Search or jump to/ })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBe(0);
});

for (const { area, persona, address } of [
  { area: "admin", persona: "ADMIN", address: SAFETY },
  {
    area: "instructor",
    persona: "INSTRUCTOR",
    address: "/teach/courses/crs_new-hire-onboarding",
  },
] as const) {
  test(`the ${area} course home stops widening on a very large screen`, async ({
    page,
  }) => {
    await signInAs(page, persona);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto(address);
    await expectFullScreen(page);

    const form = page.getByRole("form", { name: "Course home" });
    const checklist = page.getByRole("complementary", { name: "Before you publish" });
    const edges = async (locator: typeof form) => {
      const box = await locator.boundingBox();
      if (!box) throw new Error("Not on the page.");
      return { left: box.x, right: box.x + box.width, width: box.width };
    };

    // DECISIONS 317: 64rem of form, and the checklist still beside it.
    await expect(form).toHaveCSS("width", "1024px");
    expect((await edges(checklist)).left - (await edges(form)).right).toBe(24);

    // With the menu open the column is narrower than that already, and fills.
    await menuButton(page).click();
    await expect(form).toHaveCSS("width", "976px");
    expect((await edges(checklist)).right).toBe(1920 - 24);
    await menuButton(page).click();

    // A laptop's window has nothing to spare.
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(form).toHaveCSS("width", "736px");
    expect((await edges(checklist)).right).toBe(1440 - 24);
  });
}

test("a lesson's bar of blocks and Save still reach the edge of a very large screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(SAFETY);
  await expectFullScreen(page);
  await page
    .getByRole("complementary", { name: /Course outline/ })
    .getByRole("button", { name: /^What a good briefing looks like/i })
    .click();

  const right = async (box: Promise<{ x: number; width: number } | null>) => {
    const found = await box;
    return found ? found.x + found.width : null;
  };
  const bar = page.getByRole("toolbar", { name: /Add a block/ });
  await expect(bar).toBeInViewport({ ratio: 1 });
  // Inside the dock's one pixel of border.
  expect(await right(bar.boundingBox())).toBe(1920 - 25);
  expect(await right(page.locator("[data-slot=lesson-actions]").boundingBox())).toBe(
    1920 - 24,
  );
});
