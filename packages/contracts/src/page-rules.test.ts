import { describe, expect, it } from "vitest";

import { UNPLAYABLE_VIDEO_MESSAGE } from "./course";
import type { PageContent, PracticeQuestion } from "./page";
import {
  fileReferencesOf,
  findPageProblem,
  practiceQuestionProblem,
  type PageFileReference,
} from "./page-rules";

const text = (id: string) => ({ id, kind: "TEXT", style: "PLAIN", html: "<p>Hi</p>" });
const video = (id: string, playbackUrl: string) => ({
  id,
  kind: "VIDEO",
  playbackUrl,
  durationSeconds: 60,
  captionsUrl: "/api/v1/files/captions.vtt",
  transcript: null,
  requiredPercent: null,
});
const single = (correctOptionId: string) =>
  ({
    id: "q1",
    type: "SINGLE",
    prompt: "Which?",
    points: 1,
    explanation: null,
    options: [
      { id: "o1", text: "One" },
      { id: "o2", text: "Two" },
    ],
    correctOptionId,
  }) as unknown as PracticeQuestion;

const page = (...blocks: unknown[]) =>
  ({ type: "PAGE", blocks }) as unknown as PageContent;

describe("findPageProblem", () => {
  it("passes a page with nothing wrong with it", async () => {
    expect(await findPageProblem(page(text("a"), text("b")))).toBeNull();
  });

  it("refuses two blocks with one id, on the second", async () => {
    expect(await findPageProblem(page(text("a"), text("a")))).toEqual({
      field: "content.blocks.1.id",
      message: "Two blocks on this page share an id.",
    });
  });

  it("refuses a video the player cannot play", async () => {
    expect(await findPageProblem(page(video("v", "ftp://example.com/x")))).toEqual({
      field: "content.blocks.0.playbackUrl",
      message: UNPLAYABLE_VIDEO_MESSAGE,
    });
  });

  it("refuses a practice question whose right answer is not an option", async () => {
    const block = { id: "p", kind: "QUESTION", question: single("o9"), image: null };
    expect(await findPageProblem(page(block))).toEqual({
      field: "content.blocks.0.question",
      message: "Pick which option is right.",
    });
  });

  it("hands every file to the caller, placed under its block", async () => {
    const seen: PageFileReference[] = [];
    await findPageProblem(page(text("a"), video("v", "/api/v1/files/v.mp4")), (ref) => {
      seen.push(ref);
    });
    expect(seen).toEqual([
      {
        field: "content.blocks.1.playbackUrl",
        url: "/api/v1/files/v.mp4",
        purpose: "LESSON_VIDEO",
      },
      {
        field: "content.blocks.1.captionsUrl",
        url: "/api/v1/files/captions.vtt",
        purpose: "LESSON_CAPTIONS",
      },
    ]);
  });

  it("lets the caller's file check refuse first, as the API always ordered it", async () => {
    const refused = new Error("not yours");
    await expect(
      findPageProblem(page(video("v", "ftp://example.com/x")), () => {
        throw refused;
      }),
    ).rejects.toBe(refused);
  });
});

describe("fileReferencesOf", () => {
  it("finds nothing on a text block", () => {
    expect(fileReferencesOf(text("a") as never)).toEqual([]);
  });
});

describe("practiceQuestionProblem", () => {
  it("accepts a right answer that is one of the options", () => {
    expect(practiceQuestionProblem(single("o1"))).toBeNull();
  });

  it("refuses a multiple-choice answer that is not an option", () => {
    const question = {
      ...(single("o1") as object),
      type: "MULTIPLE",
      correctOptionIds: ["o1", "o9"],
    } as unknown as PracticeQuestion;
    expect(practiceQuestionProblem(question)).toBe(
      "Each right answer has to be one of the options.",
    );
  });
});
