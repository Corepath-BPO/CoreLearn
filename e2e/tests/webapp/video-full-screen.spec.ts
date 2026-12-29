import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildSeed } from "@corelearn/api-client";
import type { Page } from "@playwright/test";

import { target } from "../backend";
import {
  expect,
  expectNoAxeViolations,
  freshData,
  hideDevToolbar,
  signInAs,
  test,
} from "../fixtures";

/**
 * COR-118: a video lesson as large as the window allows, and full screen with
 * Next, Contents, Notes and everything else in it. DECISIONS 326.
 *
 * The course is one of the seed's with its lessons changed to two short
 * videos, a reading, a quiz and an assignment, so a video can be played to
 * its end here.
 */

/** Eight seconds of white: the hardest picture to read a bar over. */
const CLIP = readFileSync(
  fileURLToPath(new URL("./files/short-clip.webm", import.meta.url)),
);
const CLIP_SECONDS = 8;
const CLIP_URL = "https://video.example.com/short-clip.webm";

const SLUG = "handling-difficult-conversations";
const lesson = (id: string) => `/learn/${SLUG}/unt_${SLUG}_${id}`;
const FIRST_VIDEO = lesson("1_1");
const SECOND_VIDEO = lesson("1_2");
const READING = lesson("2_1");

test.skip(target !== "mock", "The course is made up in the mock's store.");

type Videos = {
  requiredPercent?: number | null;
  captionsUrl?: string | null;
  /** Everything but the second video is already done. */
  oneToGo?: boolean;
};

function courseOfVideos({
  requiredPercent = 90,
  captionsUrl = null,
  oneToGo = false,
}: Videos) {
  const store = buildSeed();
  const units = store.sections
    .filter((section) => section.id.startsWith(`sec_${SLUG}_`))
    .flatMap((section) => section.units);
  for (const [index, title] of ["Welcome", "Attendance and Work Schedule"].entries()) {
    const unit = units[index];
    if (!unit) throw new Error("The seed's course has changed.");
    unit.title = title;
    unit.type = "VIDEO";
    unit.completionCriteria = { kind: "REACHED_END" };
    unit.content = {
      type: "PAGE",
      blocks: [
        {
          id: `${unit.id}_b1` as typeof unit.id,
          kind: "VIDEO",
          playbackUrl: CLIP_URL,
          durationSeconds: CLIP_SECONDS,
          captionsUrl,
          transcript: null,
          requiredPercent,
        },
      ],
    };
  }
  if (oneToGo) {
    for (const progress of store.unitProgress) {
      if (!progress.unitId.includes(SLUG) || progress.unitId.endsWith("_1_2")) continue;
      progress.status = "COMPLETED";
      progress.completedAt ??= new Date().toISOString();
    }
  }
  return store;
}

async function openCourse(page: Page, videos: Videos = {}) {
  await page.route("https://video.example.com/**", (route) => {
    // In ranges, as a real file host answers, or the video cannot be seeked.
    const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? "");
    const from = Number(range?.[1] ?? 0);
    const to = range?.[2] ? Number(range[2]) : CLIP.length - 1;
    return route.fulfill({
      status: range ? 206 : 200,
      contentType: "video/webm",
      headers: {
        "accept-ranges": "bytes",
        ...(range
          ? {
              "content-range": `bytes ${String(from)}-${String(to)}/${String(CLIP.length)}`,
            }
          : {}),
      },
      body: CLIP.subarray(from, to + 1),
    });
  });
  await freshData(page);
  await page.addInitScript(
    (store: string) => {
      const ONCE = "corelearn.e2e.videos";
      if (window.sessionStorage.getItem(ONCE)) return;
      window.sessionStorage.setItem(ONCE, "1");
      window.sessionStorage.setItem("corelearn.mock.store.v1", store);
    },
    JSON.stringify(courseOfVideos(videos)),
  );
  await signInAs(page, "LEARNER");
}

const stage = (page: Page) => page.locator("#lesson-stage");
const status = (page: Page) => page.locator("#lesson-status");
/** Whether the page is in full screen, whichever way that is done. */
const isFull = (page: Page) =>
  page.evaluate(() => document.fullscreenElement?.id === "lesson-stage");
const time = (page: Page) =>
  page.locator("video").evaluate((video: HTMLVideoElement) => video.currentTime);

async function goFullScreen(page: Page) {
  await page.getByRole("button", { name: "Full screen", exact: true }).click();
  await expect.poll(() => isFull(page)).toBe(true);
}

/** Plays from the player's own button, and waits until it is really going. */
async function play(page: Page) {
  await page.locator("media-play-button").click();
  await expect.poll(() => time(page)).toBeGreaterThan(0.2);
}

test("a video takes the window's height, and nothing needs scrolling to", async ({
  page,
}) => {
  await openCourse(page);
  await page.goto(SECOND_VIDEO);
  await hideDevToolbar(page);
  const player = page.locator("media-controller");

  for (const [width, height, expected] of [
    [1920, 970, 1326],
    [1440, 800, 1024],
    [1366, 625, 713],
    [1280, 650, 757],
  ] as const) {
    await page.setViewportSize({ width, height });
    await expect
      .poll(async () => Math.abs(((await player.boundingBox())?.width ?? 0) - expected))
      .toBeLessThanOrEqual(8);
    for (const part of [
      page.getByRole("heading", { level: 1 }),
      player,
      page.getByRole("contentinfo"),
    ]) {
      await expect(part).toBeInViewport({ ratio: 0.99 });
    }
    const [video, footer] = [
      await player.boundingBox(),
      await page.getByRole("contentinfo").boundingBox(),
    ];
    // The footer sticks to the window, so it could be over the picture.
    expect((video?.y ?? 0) + (video?.height ?? 0)).toBeLessThanOrEqual(footer?.y ?? 0);
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollHeight - document.documentElement.clientHeight,
      ),
    ).toBe(0);
  }
  // The footer says how much is left; the line under the video is gone.
  await expect(status(page)).toHaveText(/^Watch 90% of the video to go on/);
  await expect(page.getByText(/^Watched/)).toHaveCount(0);
});

test("on a phone the video is edge to edge, with every control on it", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCourse(page, { captionsUrl: "/media/sample-captions.vtt" });
  await page.goto(SECOND_VIDEO);
  await hideDevToolbar(page);

  const player = page.locator("media-controller");
  await expect
    .poll(async () => await player.boundingBox())
    .toMatchObject({ x: 0, width: 390 });
  const controls = player.locator(
    "media-play-button, media-seek-backward-button, media-seek-forward-button, media-time-range, media-mute-button, media-playback-rate-button, media-captions-button, media-chrome-button",
  );
  await expect(controls).toHaveCount(8);
  for (const control of await controls.all()) {
    await expect(control).toBeInViewport({ ratio: 1 });
    const box = await control.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
  // Two rows: the seek bar, and every button under it.
  const seek = await player.locator("media-time-range").boundingBox();
  const playButton = await player.locator("media-play-button").boundingBox();
  expect(playButton?.y ?? 0).toBeGreaterThanOrEqual((seek?.y ?? 0) + (seek?.height ?? 0));
});

test("full screen has every control, and Next waits there for the must-watch amount", async ({
  page,
}) => {
  await openCourse(page);
  await page.goto(FIRST_VIDEO);
  await hideDevToolbar(page);
  await goFullScreen(page);

  const next = page.getByRole("button", { name: "Next lesson, locked" });
  for (const name of [
    "Contents",
    "Notes",
    "Keyboard shortcuts",
    "Leave full screen",
    "Previous lesson",
  ]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeInViewport({
      ratio: 1,
    });
  }
  await expect(next).toBeInViewport({ ratio: 1 });
  await expect(next).toBeDisabled();
  await expect(next).toHaveAccessibleDescription(/^Watch 90% of the video to go on/);
  // The first lesson has nothing before it, here as in the footer.
  await expect(page.getByRole("button", { name: "Previous lesson" })).toBeDisabled();
  await expect(page.locator("#lesson-status")).toHaveCount(1);
  await expectNoAxeViolations(page, "#lesson-stage");

  // Neither the keyboard nor a skip gets past what has been watched.
  await play(page);
  await page.locator("media-seek-forward-button").click();
  await expect(page.getByText(/^You can skip ahead once you have watched/)).toBeVisible();
  expect(await time(page)).toBeLessThan(4);
  await page.keyboard.press("k");
  await expect(page).toHaveURL(new RegExp(`${FIRST_VIDEO}$`));

  // Watched, it opens, and Next goes to the next video without leaving.
  await expect(status(page)).toHaveText("Enough watched: Next finishes this lesson");
  await page.getByRole("button", { name: "Next lesson", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`${SECOND_VIDEO}$`));
  await expect(
    page.getByRole("heading", { level: 1, name: "Attendance and Work Schedule" }),
  ).toBeVisible();
  expect(await isFull(page)).toBe(true);
  // It plays by itself, and is locked in its turn.
  await expect.poll(() => time(page)).toBeGreaterThan(0.2);
  await expect(page.getByRole("button", { name: "Next lesson, locked" })).toBeDisabled();
});

test("at the end the screen stays full, and says what is next", async ({ page }) => {
  await openCourse(page);
  await page.goto(SECOND_VIDEO);
  await hideDevToolbar(page);
  await goFullScreen(page);
  await play(page);

  await expect(page.getByText("Video finished", { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  expect(await isFull(page)).toBe(true);
  await expect(page.getByText(/^Next: Lesson 3 · .+ · Reading$/)).toBeVisible();
  await expect(page.getByText("Opens outside full screen")).toBeVisible();
  // The panel is over the picture and not over the controls.
  await page.locator("media-mute-button").click({ trial: true });
  await expect(page.getByText(/^Video finished\. Next: /)).toHaveCount(1);
  await expectNoAxeViolations(page, "#lesson-stage");

  // Watch again plays it again, with the panel gone.
  await page.getByRole("button", { name: "Watch again" }).click();
  await expect(page.getByText("Video finished", { exact: true })).toHaveCount(0);
  await expect.poll(() => time(page)).toBeLessThan(4);

  // A reading is not for full screen: it opens as it always has, at its title.
  await page.getByRole("button", { name: "Next lesson", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(READING));
  await expect.poll(() => isFull(page)).toBe(false);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await expect(page.getByRole("banner").getByText("Course home")).toBeVisible();
});

test("the bars go together when nobody is there, and stay for the keyboard", async ({
  page,
}) => {
  await openCourse(page, { requiredPercent: null });
  await page.goto(SECOND_VIDEO);
  await hideDevToolbar(page);
  await goFullScreen(page);
  await page.mouse.move(600, 300);

  // The button's tooltip goes with the pointer, though its icon has changed.
  await expect
    .poll(() =>
      page
        .getByRole("button", { name: "Leave full screen" })
        .evaluate((button) => button.matches(":hover")),
    )
    .toBe(false);

  const bars = page.locator("[data-stage-bar]");
  await expect(bars).toHaveCount(3);
  const opacities = () =>
    bars.evaluateAll((all) => all.map((bar) => getComputedStyle(bar).opacity));
  // Paused, they stay.
  await page.waitForTimeout(3500);
  expect(await opacities()).toEqual(["1", "1", "1"]);

  // Round and round: at its end it would stop, and the bars come back.
  await page.locator("video").evaluate((video: HTMLVideoElement) => {
    video.loop = true;
  });
  await page.keyboard.press("Space");
  await expect.poll(opacities, { timeout: 6000 }).toEqual(["0", "0", "0"]);
  await page.mouse.move(620, 320);
  await expect.poll(opacities).toEqual(["1", "1", "1"]);
  await expect.poll(opacities, { timeout: 6000 }).toEqual(["0", "0", "0"]);

  // Tab finds them while they are hidden, and they wait for as long as it takes.
  await page.keyboard.press("Tab");
  await expect.poll(opacities).toEqual(["1", "1", "1"]);
  await page.waitForTimeout(3800);
  expect(await opacities()).toEqual(["1", "1", "1"]);
});

test("enough watched with the bars away is said once, over the picture", async ({
  page,
}) => {
  // Two thirds of eight seconds: after the bars have gone, before the end.
  await openCourse(page, { requiredPercent: 65 });
  await page.goto(SECOND_VIDEO);
  await hideDevToolbar(page);
  await goFullScreen(page);
  await page.mouse.move(600, 300);
  await page.keyboard.press("Space");

  const pill = page.getByText("Enough watched. Next is open", { exact: true });
  await expect(pill).toBeVisible({ timeout: 15_000 });
  // It neither brings the bars back nor stops the video.
  await expect(stage(page)).toHaveAttribute("data-bars", "hidden");
  expect(
    await page.locator("video").evaluate((video: HTMLVideoElement) => video.paused),
  ).toBe(false);
  // For the eyes only: the status line is what a screen reader hears.
  await expect(pill).toHaveAttribute("aria-hidden", "true");
  await expect(status(page)).toHaveText("Enough watched: Next finishes this lesson");
  await expect(pill).toHaveCount(0, { timeout: 6000 });
});

test("finishing the course in full screen says so there", async ({ page }) => {
  await openCourse(page, { requiredPercent: null, oneToGo: true });
  await page.goto(SECOND_VIDEO);
  await hideDevToolbar(page);
  await goFullScreen(page);
  await play(page);

  await page.getByRole("button", { name: "Next lesson", exact: true }).click();
  const dialog = stage(page).getByRole("dialog");
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await expect(dialog).toContainText(/complete|finished/i);
  expect(await isFull(page)).toBe(true);
});

test("Contents, Notes and the shortcuts open inside full screen", async ({ page }) => {
  await openCourse(page, { requiredPercent: null });
  await page.goto(SECOND_VIDEO);
  await hideDevToolbar(page);

  // F, as well as the button.
  await expect(page.getByRole("button", { name: "Full screen" })).toBeVisible();
  await page.keyboard.press("f");
  await expect.poll(() => isFull(page)).toBe(true);

  await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
  await expect(stage(page).getByRole("dialog")).toContainText("Video full screen");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  await page.getByRole("button", { name: "Notes", exact: true }).click();
  const notes = stage(page).getByRole("dialog", { name: "Notes" });
  // An "f" in a note is a letter, not a way out.
  await notes.getByRole("textbox").fill("");
  await notes.getByRole("textbox").pressSequentially("half off");
  await notes.getByRole("button", { name: /save|add/i }).click();
  await expect(notes.getByText("half off")).toBeVisible();
  expect(await isFull(page)).toBe(true);
  await notes.getByRole("button", { name: "Close notes" }).click();

  await page.getByRole("button", { name: "Contents", exact: true }).click();
  const contents = stage(page).getByRole("dialog", { name: "Contents" });
  await contents.getByRole("link", { name: /Welcome/ }).click();
  await expect(page).toHaveURL(new RegExp(`${FIRST_VIDEO}$`));
  await expect(page.getByRole("heading", { level: 1, name: "Welcome" })).toBeVisible();
  expect(await isFull(page)).toBe(true);

  // To the quiz: out of full screen, and it can be sat.
  await page.getByRole("button", { name: "Contents", exact: true }).click();
  await contents.getByRole("link", { name: /Check your approach/ }).click();
  await expect.poll(() => isFull(page)).toBe(false);
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  await page.getByRole("button", { name: /start|take it/i }).click();
  await expect(page.getByRole("contentinfo")).toHaveCount(1);
});

test("leaving full screen keeps the drawer, the place and the video going", async ({
  page,
}) => {
  await openCourse(page, { requiredPercent: null });
  await page.goto(SECOND_VIDEO);
  await hideDevToolbar(page);
  await goFullScreen(page);
  await play(page);
  await page.getByRole("button", { name: "Contents", exact: true }).click();

  // What Escape does in a browser that has a window to leave full screen in.
  await page.evaluate(() => document.exitFullscreen());
  await expect(stage(page)).not.toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("dialog", { name: "Contents" })).toBeVisible();
  expect(await time(page)).toBeGreaterThan(0.2);
  expect(
    await page.locator("video").evaluate((video: HTMLVideoElement) => video.paused),
  ).toBe(false);
});

test("where a browser has no full screen, the lesson fills the window", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // As on an iPhone: only a bare video could go full screen.
  await page.addInitScript(() => {
    Object.defineProperty(document, "fullscreenEnabled", { get: () => false });
  });
  await openCourse(page);
  await page.goto(SECOND_VIDEO);
  await hideDevToolbar(page);
  await page.evaluate(() => {
    window.scrollTo({ top: 40 });
  });
  const before = await page.evaluate(() => window.scrollY);

  await page.getByRole("button", { name: "Full screen", exact: true }).click();
  await expect(stage(page)).toHaveCSS("position", "fixed");
  expect(await stage(page).boundingBox()).toEqual({
    x: 0,
    y: 0,
    width: 390,
    height: 844,
  });
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    // The narrowest a page has to work at (WCAG 1.4.10).
    [320, 568],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const name of [
      "Contents",
      "Notes",
      "Keyboard shortcuts",
      "Leave full screen",
      "Previous lesson",
      "Next lesson, locked",
    ]) {
      await expect(page.getByRole("button", { name, exact: true })).toBeInViewport({
        ratio: 1,
      });
    }
  }

  // Escape closes what is open first, then leaves.
  await page.getByRole("button", { name: "Contents", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(stage(page)).toHaveCSS("position", "fixed");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press("Escape");
  await expect(stage(page)).toHaveCSS("position", "static");
  expect(await page.evaluate(() => window.scrollY)).toBe(before);
});
