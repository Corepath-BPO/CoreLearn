import { describe, expect, it } from "vitest";
import { toId, type PageBlock } from "@corelearn/contracts";

import { gatesOf, partTitle, partWith, partsOf, stagedVideoIn } from "./lesson-parts";

const text = (id: string, html = "<p>Words.</p>"): PageBlock => ({
  id: toId(id),
  kind: "TEXT",
  style: "PLAIN",
  html,
});

const video = (id: string, requiredPercent: number | null = 80): PageBlock => ({
  id: toId(id),
  kind: "VIDEO",
  playbackUrl: "/sample.mp4",
  durationSeconds: 120,
  captionsUrl: null,
  transcript: null,
  requiredPercent,
});

const pdf = (id: string): PageBlock => ({
  id: toId(id),
  kind: "PDF",
  fileUrl: "/sample.pdf",
  pageCount: 3,
  downloadable: false,
});

const divider = (id: string): PageBlock => ({
  id: toId(id),
  kind: "DIVIDER",
  style: "LINE",
});
const carryOn = (id: string): PageBlock => ({
  id: toId(id),
  kind: "CONTINUE",
  label: "Continue",
});

const ids = (blocks: readonly PageBlock[]) => blocks.map((block) => block.id);

describe("partsOf", () => {
  it("keeps a lesson on one screen, videos and PDFs where they were put", () => {
    const parts = partsOf([text("a"), text("b"), video("v"), text("c"), pdf("p")]);
    expect(parts.map((part) => part.kind)).toEqual(["reading"]);
    expect(parts.map((part) => ids(part.blocks))).toEqual([["a", "b", "v", "c", "p"]]);
  });

  it("gives the screen to a video or PDF that is alone on it", () => {
    expect(partsOf([video("v")]).map((part) => part.kind)).toEqual(["video"]);
    const parts = partsOf([text("a"), carryOn("k"), pdf("p"), carryOn("k2"), text("b")]);
    expect(parts.map((part) => part.kind)).toEqual(["reading", "pdf", "reading"]);
  });

  it("calls two videos on one screen reading, and keeps both", () => {
    const [part] = partsOf([video("v1"), video("v2")]);
    expect(part?.kind).toBe("reading");
    expect(part && ids(part.blocks)).toEqual(["v1", "v2"]);
  });

  it("starts a new part at each Continue, and drops the Continue itself", () => {
    const parts = partsOf([text("a"), carryOn("k"), text("b")]);
    expect(parts.map((part) => ids(part.blocks))).toEqual([["a"], ["b"]]);
  });

  it("does not make a screen of a divider on its own, or show one beside a lone video", () => {
    const parts = partsOf([
      video("v1"),
      divider("d"),
      carryOn("k"),
      divider("d2"),
      carryOn("k2"),
      video("v2"),
    ]);
    expect(parts.map((part) => [part.kind, ids(part.blocks)])).toEqual([
      ["video", ["v1"]],
      ["video", ["v2"]],
    ]);
  });

  it("always has one part, even for an empty page", () => {
    expect(partsOf([])).toEqual([{ kind: "reading", blocks: [] }]);
  });
});

describe("gatesOf", () => {
  it("is the must-watch videos in a part, and only those", () => {
    const [watch, optional] = partsOf([
      text("a"),
      video("v1"),
      video("v3"),
      carryOn("k"),
      video("v2", null),
    ]);
    expect(ids(gatesOf(watch))).toEqual(["v1", "v3"]);
    expect(gatesOf(optional)).toEqual([]);
    expect(gatesOf(undefined)).toEqual([]);
  });
});

describe("partWith", () => {
  it("finds the part a block is in", () => {
    const parts = partsOf([text("a"), carryOn("k"), text("b"), video("v")]);
    expect(partWith(parts, "v")).toBe(1);
    expect(partWith(parts, "missing")).toBe(-1);
  });
});

describe("partTitle", () => {
  it("names a reading part by its first heading, as plain text", () => {
    const [part] = partsOf([text("a", "<p>x</p><h2>Build &amp; <em>publish</em></h2>")]);
    expect(part && partTitle(part)).toBe("Build & publish");
  });

  it("names other parts by what they are", () => {
    const [watch, reading] = partsOf([video("v"), carryOn("k"), text("a")]);
    expect(watch && partTitle(watch)).toBe("The video");
    expect(reading && partTitle(reading)).toBe("More to read");
  });
});

describe("stagedVideoIn", () => {
  it("is the video a part is", () => {
    const [part] = partsOf([video("v")]);
    expect(stagedVideoIn(part, "another")?.id).toBe("v");
  });

  it("is not a video a reading has in it, unless its button was pressed", () => {
    const [part] = partsOf([text("t"), video("v"), video("w")]);
    expect(stagedVideoIn(part, "another")).toBeNull();
    expect(stagedVideoIn(part, null)).toBeNull();
    expect(stagedVideoIn(part, "w")?.id).toBe("w");
  });

  it("is nothing on a part without one, or without a part", () => {
    expect(stagedVideoIn(partsOf([pdf("p")])[0], null)).toBeNull();
    expect(stagedVideoIn(undefined, "v")).toBeNull();
  });
});
