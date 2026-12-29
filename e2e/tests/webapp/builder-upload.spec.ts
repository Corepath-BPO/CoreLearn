import { fileURLToPath } from "node:url";

import type { Page } from "@playwright/test";

import { target } from "../backend";
import { expect, freshData, signInAs, test } from "../fixtures";

/**
 * COR-29 F04: a video still uploading was part of nothing.
 *
 * Save stayed on and saved the lesson without it; leaving gave no warning and
 * lost it; and when it did finish, it wrote the block back as it was when the
 * file was chosen, over whatever had been typed since.
 *
 * The mock answers an upload in one go, so its latency is turned up to "slow"
 * (1.2 to 2.4 seconds a request) to leave a window in which it is running.
 *
 * The mock has nowhere to keep a video, so the address it hands back is a
 * public test stream (`standIn` in the mock client), not `/api/v1/files/…`.
 * The editor reads that as a link, so these tests look for the upload having
 * finished (the note goes, Save comes back) and for the address in the saved
 * lesson, not for "A video is uploaded".
 *
 * That stream is on the internet, and is kept from loading here. The preview
 * fills in the lesson's length once it has read the video's, which is a change
 * still to save; read while Save was running, it left "Unsaved changes" where
 * these tests look for "Saved", whenever the network was slow enough (COR-87).
 * The length itself is covered by the last test, with a video kept here (COR-95).
 */

const VIDEO = {
  name: "clip.mp4",
  mimeType: "video/mp4",
  buffer: Buffer.from("not empty"),
};
const CAPTIONS = "https://example.com/captions.vtt";
const STILL_UPLOADING = /A file is still uploading/;
/** What the mock answers a video upload with. */
const MOCK_VIDEO_ADDRESS = /test-streams\.mux\.dev/;
const MOCK_VIDEO_FILES = "https://test-streams.mux.dev/**";
/** 95 seconds of one colour, answered by the test itself: nothing leaves the machine. */
const LINKED_VIDEO = "https://video.example.com/walkthrough.webm";
const LINKED_VIDEO_FILE = fileURLToPath(
  new URL("./files/walkthrough.webm", import.meta.url),
);

test.skip(target !== "mock", "Holding an upload open is done with the mock's latency.");

test.beforeEach(async ({ page }) => {
  await page.route(MOCK_VIDEO_FILES, (route) => route.abort());
  await freshData(page);
  await signInAs(page, "ADMIN");
});

/**
 * A new video lesson in a seeded course, open in the builder. Picked as a
 * video from Add, it is made as one (DECISIONS 304), so there is nothing to
 * save before the upload.
 */
async function newVideoLesson(page: Page) {
  await page.goto("/admin/courses/crs_workplace-safety-essentials");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("menuitem", { name: /^Standard content/ }).click();
  await page.getByRole("menuitem", { name: /^Video/ }).click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Part 1 · Video" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
}

async function slowRequests(page: Page) {
  await page.getByRole("button", { name: "Open the mock data toolbar" }).click();
  await page.getByRole("radio", { name: "Slow" }).click();
  await page.getByRole("button", { name: "Close the mock data toolbar" }).click();
}

test("a video still uploading holds Save, and keeps what was typed meanwhile", async ({
  page,
}) => {
  await newVideoLesson(page);
  await slowRequests(page);

  await page.getByLabel("Upload the video").setInputFiles(VIDEO);
  // Typed while the video is still going up.
  await page.getByLabel("Captions", { exact: true }).fill(CAPTIONS);

  await expect(page.getByText(STILL_UPLOADING)).toBeVisible();
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();

  // Finished: the note goes and Save comes back.
  await expect(page.getByText(STILL_UPLOADING)).toBeHidden({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
  // The finished upload did not put the captions back to empty.
  await expect(page.getByLabel("Captions", { exact: true })).toHaveValue(CAPTIONS);

  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible({ timeout: 15_000 });

  // Saved with the video and the captions both.
  await page.reload();
  await expect(page.getByLabel("Video link")).toHaveValue(MOCK_VIDEO_ADDRESS, {
    timeout: 15_000,
  });
  await expect(page.getByLabel("Captions", { exact: true })).toHaveValue(CAPTIONS);
});

test("leaving while a video uploads asks first, and will not save it half-done", async ({
  page,
}) => {
  await newVideoLesson(page);
  await slowRequests(page);

  await page.getByLabel("Upload the video").setInputFiles(VIDEO);
  await expect(page.getByText(STILL_UPLOADING)).toBeVisible();

  // Somewhere else in the builder: it asks before leaving this lesson.
  await page.getByRole("button", { name: /^Course home/ }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Save them" }).click();
  await expect(dialog.getByText(STILL_UPLOADING)).toBeVisible();

  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(dialog).toBeHidden();
  // Still on the lesson, and the upload finishes there.
  await expect(page.getByText(STILL_UPLOADING)).toBeHidden({ timeout: 15_000 });
  await expect(page.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
});

test("a video's length fills in the lesson's minutes, and is saved with it", async ({
  page,
}) => {
  await page.route(LINKED_VIDEO, (route) =>
    route.fulfill({ path: LINKED_VIDEO_FILE, contentType: "video/webm" }),
  );
  await newVideoLesson(page);
  const minutes = page.getByLabel("How long it takes");
  await expect(minutes).not.toHaveValue("2");

  await page.getByRole("radio", { name: "Use a link" }).click();
  await page.getByLabel("Video link").fill(LINKED_VIDEO);

  // 95 seconds is two minutes of a lesson.
  await expect(minutes).toHaveValue("2");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText(/^Saved$/)).toBeVisible();

  await page.reload();
  await expect(minutes).toHaveValue("2");
});
