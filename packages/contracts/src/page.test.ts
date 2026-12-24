import { describe, expect, it } from "vitest";

import {
  PAGE_UNIT_TYPES,
  PageBlockSchema,
  PageContentSchema,
  isPlaceholderBlock,
  leadTypeOf,
  newBlock,
  newPageFor,
  type PageBlockKind,
} from "./page";
import { toId } from "./primitives";

/** Every kind of block, read off the union so a new one cannot be missed here. */
const KINDS: PageBlockKind[] = PageBlockSchema.options.map(
  (option) => option.shape.kind.value,
);

describe("a new block", () => {
  it.each(KINDS)("of kind %s is a valid block as soon as it is added", (kind) => {
    // The builder adds blocks with this and saves them as they are; one that
    // did not parse would be a page nobody could save.
    expect(PageBlockSchema.safeParse(newBlock(kind, `b_${kind}`)).success).toBe(true);
  });

  it("is flagged as unfinished unless it has nothing to fill in", () => {
    // Every block with words or a file starts with a stand-in, and a page still
    // holding one is unfinished. DECISIONS 238 — this used to let the starter
    // text of a list, question, flashcards, tabs, process and chart through.
    const finished = KINDS.filter(
      (kind) => !isPlaceholderBlock(newBlock(kind, `b_${kind}`)),
    );
    expect(finished.sort()).toEqual(["CONTINUE", "DIVIDER"]);
  });

  it("stays unfinished when text is typed after the stand-in", () => {
    const block = newBlock("TEXT", "b_text");
    if (block.kind !== "TEXT") throw new Error("not a text block");
    expect(
      isPlaceholderBlock({
        ...block,
        html: "<p>Write this lesson.A hazard is anything that could hurt someone.</p>",
      }),
    ).toBe(true);
    expect(isPlaceholderBlock({ ...block, html: "<p>A hazard is anything.</p>" })).toBe(
      false,
    );
  });

  it("is finished once a question's starter words are replaced", () => {
    const block = newBlock("QUESTION", "b_q");
    if (block.kind !== "QUESTION" || block.question.type !== "SINGLE") {
      throw new Error("not a single-answer question");
    }
    const [right, wrong] = block.question.options;
    expect(
      isPlaceholderBlock({
        ...block,
        question: {
          ...block.question,
          prompt: "You see a trailing cable. What do you do first?",
          options: [
            { id: right!.id, text: "Make it safe, then report it" },
            { id: wrong!.id, text: "Step over it" },
          ],
        },
      }),
    ).toBe(false);
  });
});

describe("a list's starter points", () => {
  it("are unfinished when the list's first point is untouched", () => {
    // The builder shows them as placeholders, not as words. DECISIONS 289.
    const list = (items: string[]) =>
      isPlaceholderBlock({ id: toId("b_l"), kind: "LIST", style: "BULLETED", items });
    expect(list(["First point"])).toBe(true);
    // Add a point has stored "Another point" for a long time, so live lessons
    // hold it. Counting it would hide those lessons from learners (unit
    // readiness uses the same test), so the check leaves it alone.
    expect(list(["Check the forks", "Another point"])).toBe(false);
    expect(list(["Check the forks", "Check the mast"])).toBe(false);
  });
});

describe("a new lesson", () => {
  it.each(PAGE_UNIT_TYPES)("of type %s is a page that reads as that type", (type) => {
    const page = newPageFor(type, "b1");
    expect(PageContentSchema.safeParse(page).success).toBe(true);
    expect(leadTypeOf(page)).toBe(type);
  });
});

describe("leadTypeOf", () => {
  it("is the first video, audio, PDF or embed, whatever comes before it", () => {
    const page = {
      type: "PAGE" as const,
      blocks: [newBlock("TEXT", "a"), newBlock("FLASHCARDS", "b"), newBlock("PDF", "c")],
    };
    expect(leadTypeOf(page)).toBe("PDF");
  });

  it("is Reading for a page with none of those", () => {
    const page = {
      type: "PAGE" as const,
      blocks: [newBlock("CHART", "a"), newBlock("QUESTION", "b")],
    };
    expect(leadTypeOf(page)).toBe("TEXT");
  });
});
