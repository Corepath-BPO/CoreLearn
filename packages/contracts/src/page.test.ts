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

  it("is flagged as unfinished only where it holds a stand-in an author has to replace", () => {
    const unfinished = KINDS.filter((kind) =>
      isPlaceholderBlock(newBlock(kind, `b_${kind}`)),
    );
    expect(unfinished.sort()).toEqual(
      ["AUDIO", "EMBED", "IMAGE", "LABELLED_GRAPHIC", "PDF", "TEXT", "VIDEO"].sort(),
    );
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
