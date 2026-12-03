import { describe, expect, it } from "vitest";
import { toId, type PageBlock } from "@corelearn/contracts";

import { gatesOf, partTitle, partWith, partsOf } from "./lesson-parts";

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
  it("gives every video and PDF a screen of its own", () => {
    const parts = partsOf([text("a"), text("b"), video("v"), text("c"), pdf("p")]);
    expect(parts.map((part) => part.kind)).toEqual([
      "reading",
      "video",
      "reading",
      "pdf",
    ]);
    expect(parts.map((part) => ids(part.blocks))).toEqual([
      ["a", "b"],
      ["v"],
      ["c"],
      ["p"],
    ]);
  });

  it("starts a new part at each Continue, and drops the Continue itself", () => {
    const parts = partsOf([text("a"), carryOn("k"), text("b")]);
    expect(parts.map((part) => ids(part.blocks))).toEqual([["a"], ["b"]]);
  });

  it("does not make a screen of a divider left between two videos", () => {
    const parts = partsOf([video("v1"), divider("d"), video("v2"), carryOn("k")]);
    expect(parts.map((part) => ids(part.blocks))).toEqual([["v1"], ["v2"]]);
  });

  it("always has one part, even for an empty page", () => {
    expect(partsOf([])).toEqual([{ kind: "reading", blocks: [] }]);
  });
});

describe("gatesOf", () => {
  it("is the must-watch videos in a part, and only those", () => {
    const [watch, optional] = partsOf([video("v1"), video("v2", null)]);
    expect(ids(gatesOf(watch))).toEqual(["v1"]);
    expect(gatesOf(optional)).toEqual([]);
    expect(gatesOf(undefined)).toEqual([]);
  });
});

describe("partWith", () => {
  it("finds the part a block is in", () => {
    const parts = partsOf([text("a"), video("v")]);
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
    const [watch, reading] = partsOf([video("v"), text("a")]);
    expect(watch && partTitle(watch)).toBe("The video");
    expect(reading && partTitle(reading)).toBe("More to read");
  });
});
