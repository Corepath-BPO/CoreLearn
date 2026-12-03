import { describe, expect, it } from "vitest";
import { TEXT_PLACEHOLDER_HTML, toId, type PageBlock } from "@corelearn/contracts";

import { partsOf } from "@/features/player/lesson-parts";

import {
  blocksOfParts,
  editorPartsOf,
  insertPart,
  isSkippedPart,
  isUnstartedPage,
  joinWithPrevious,
  movePart,
  newPart,
  removePart,
  shownAsHint,
  splitPart,
} from "./part-blocks";

/** DECISIONS 276: the builder's parts are the player's, written back as blocks. */

const text = (id: string, html = "<p>Words.</p>"): PageBlock => ({
  id: toId(id),
  kind: "TEXT",
  style: "PLAIN",
  html,
});

const video = (id: string): PageBlock => ({
  id: toId(id),
  kind: "VIDEO",
  playbackUrl: "/sample.mp4",
  durationSeconds: 120,
  captionsUrl: null,
  transcript: null,
  requiredPercent: 90,
});

const pdf = (id: string): PageBlock => ({
  id: toId(id),
  kind: "PDF",
  fileUrl: "/sample.pdf",
  pageCount: 3,
  downloadable: true,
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

const list = (
  id: string,
  style: "BULLETED" | "NUMBERED",
  items: string[],
): PageBlock => ({ id: toId(id), kind: "LIST", style, items });

function counter() {
  let n = 0;
  return () => `new-${String((n += 1))}`;
}

const ids = (blocks: readonly PageBlock[]) => blocks.map((block) => block.id as string);

/** What the player makes of some blocks: each part's kind and block ids. */
const asPlayed = (blocks: readonly PageBlock[]) =>
  partsOf(blocks).map((part) => [part.kind, ids(part.blocks)]);

describe("editorPartsOf", () => {
  it("cuts a page where the player does", () => {
    const blocks = [text("a"), text("b"), video("v"), carryOn("c"), text("d"), pdf("p")];
    const parts = editorPartsOf(blocks);
    expect(parts.map((part) => [part.kind, ids(part.blocks)])).toEqual(asPlayed(blocks));
  });

  it("remembers the Continue that opened a reading part", () => {
    const parts = editorPartsOf([text("a"), carryOn("c"), text("b")]);
    expect(parts[1]?.opener?.id).toBe("c");
    expect(parts[0]?.opener).toBeNull();
  });

  it("keeps a part that is only a divider, and says learners skip it", () => {
    const parts = editorPartsOf([video("v1"), divider("d"), video("v2")]);
    expect(parts.map((part) => part.kind)).toEqual(["video", "reading", "video"]);
    expect(parts[1] && isSkippedPart(parts[1])).toBe(true);
    expect(parts[0] && isSkippedPart(parts[0])).toBe(false);
  });

  it("drops a Continue that opens nothing", () => {
    const parts = editorPartsOf([carryOn("c0"), text("a"), carryOn("c1"), carryOn("c2")]);
    expect(parts.map((part) => ids(part.blocks))).toEqual([["a"]]);
  });
});

describe("blocksOfParts", () => {
  it("gives back the page it was cut from, when the page was tidy", () => {
    const blocks = [text("a"), carryOn("c"), text("b"), video("v"), text("d"), pdf("p")];
    expect(ids(blocksOfParts(editorPartsOf(blocks), counter()))).toEqual(ids(blocks));
  });

  it("puts a Continue only between two reading parts in a row", () => {
    const make = counter();
    const parts = [
      newPart("reading", make),
      newPart("reading", make),
      newPart("video", make),
      newPart("reading", make),
    ];
    const kinds = blocksOfParts(parts, make).map((block) => block.kind);
    expect(kinds).toEqual(["TEXT", "CONTINUE", "TEXT", "VIDEO", "TEXT"]);
  });

  it("reuses a part's own Continue rather than making a new one", () => {
    const parts = editorPartsOf([text("a"), carryOn("keep"), text("b")]);
    const make = counter();
    expect(ids(blocksOfParts(parts, make))).toEqual(["a", "keep", "b"]);
  });

  it("drops a Continue that has nothing to keep apart any more", () => {
    const parts = editorPartsOf([text("a"), carryOn("c"), text("b")]);
    const withoutFirst = removePart(parts, 0);
    expect(ids(blocksOfParts(withoutFirst, counter()))).toEqual(["b"]);
  });
});

describe("changing the parts", () => {
  const page = [text("a"), text("b"), text("c"), video("v")];

  it("splits a reading part, and the player sees two parts", () => {
    const make = counter();
    const split = blocksOfParts(splitPart(editorPartsOf(page), 0, 2), make);
    expect(asPlayed(split)).toEqual([
      ["reading", ["a", "b"]],
      ["reading", ["c"]],
      ["video", ["v"]],
    ]);
    expect(split[2]?.kind).toBe("CONTINUE");
  });

  it("will not split into an empty part", () => {
    const parts = editorPartsOf(page);
    expect(splitPart(parts, 0, 0)).toEqual(parts);
    expect(splitPart(parts, 0, 3)).toEqual(parts);
    expect(splitPart(parts, 1, 0)).toEqual(parts);
  });

  it("joins a split back up, and the Continue goes", () => {
    const make = counter();
    const split = editorPartsOf(
      blocksOfParts(splitPart(editorPartsOf(page), 0, 1), make),
    );
    const joined = blocksOfParts(joinWithPrevious(split, 1), make);
    expect(ids(joined)).toEqual(ids(page));
  });

  it("only joins a reading part onto a reading part", () => {
    const parts = editorPartsOf(page);
    expect(joinWithPrevious(parts, 1)).toEqual(parts);
    expect(joinWithPrevious(parts, 0)).toEqual(parts);
  });

  it("adds a new part where it is asked for, starting with its own block", () => {
    const make = counter();
    const parts = insertPart(editorPartsOf(page), 1, newPart("pdf", make));
    expect(asPlayed(blocksOfParts(parts, make)).map(([kind]) => kind)).toEqual([
      "reading",
      "pdf",
      "video",
    ]);
  });

  it("adds a reading part after a reading part with a Continue between", () => {
    const make = counter();
    const parts = insertPart(editorPartsOf(page), 1, newPart("reading", make));
    const blocks = blocksOfParts(parts, make);
    expect(blocks.map((block) => block.kind)).toEqual([
      "TEXT",
      "TEXT",
      "TEXT",
      "CONTINUE",
      "TEXT",
      "VIDEO",
    ]);
  });

  it("moves a part with its blocks, keeping their ids", () => {
    const moved = blocksOfParts(movePart(editorPartsOf(page), 1, -1), counter());
    expect(ids(moved)).toEqual(["v", "a", "b", "c"]);
    expect(movePart(editorPartsOf(page), 0, -1)).toEqual(editorPartsOf(page));
  });

  it("moving a reading part next to another keeps them apart", () => {
    const blocks = [text("a"), video("v"), text("b")];
    const moved = blocksOfParts(movePart(editorPartsOf(blocks), 1, 1), counter());
    expect(asPlayed(moved)).toEqual([
      ["reading", ["a"]],
      ["reading", ["b"]],
      ["video", ["v"]],
    ]);
  });
});

describe("isUnstartedPage", () => {
  it("is a page that is only the text block a lesson is made with", () => {
    expect(
      isUnstartedPage({ type: "PAGE", blocks: [text("a", TEXT_PLACEHOLDER_HTML)] }),
    ).toBe(true);
    expect(isUnstartedPage({ type: "PAGE", blocks: [text("a")] })).toBe(false);
    expect(
      isUnstartedPage({
        type: "PAGE",
        blocks: [text("a", TEXT_PLACEHOLDER_HTML), video("v")],
      }),
    ).toBe(false);
  });
});

describe("shownAsHint", () => {
  it("says a numbered list becomes step cards", () => {
    expect(shownAsHint(list("l", "NUMBERED", ["Open it", "Fill it in", "Save"]))).toBe(
      "Learners see these as 3 step cards.",
    );
  });

  it("says a list of terms becomes term cards", () => {
    expect(
      shownAsHint(
        list("l", "BULLETED", ["Outline — the modules", "Parts — one screen each"]),
      ),
    ).toBe("Learners see these as 2 term cards.");
  });

  it("says a text block's bold-term list becomes term cards", () => {
    const html =
      "<ul><li><p><strong>My courses</strong> — the ones you teach</p></li><li><p><strong>Grading</strong> — work to mark</p></li></ul>";
    expect(shownAsHint(text("t", html))).toBe("Learners see these as 2 term cards.");
  });

  it("says nothing of a plain list or prose", () => {
    expect(
      shownAsHint(list("l", "BULLETED", ["Bring a pen", "Arrive early"])),
    ).toBeNull();
    expect(shownAsHint(text("t"))).toBeNull();
  });
});
