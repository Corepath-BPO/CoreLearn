import { describe, expect, it } from "vitest";
import {
  PageContentSchema,
  firstUnfinishedBlock,
  isPlaceholderBlock,
  leadTypeOf,
} from "@corelearn/contracts";

import {
  LESSON_TEMPLATES,
  blocksOfTemplate,
  kindsOfTemplate,
} from "@/features/admin/builder/lesson-templates";
import { editorPartsOf, isUnstartedPage } from "@/features/admin/builder/part-blocks";

/** Ids as the builder makes them: one nobody else on the page has. */
function counter() {
  let next = 0;
  return () => {
    next += 1;
    return `blk_${String(next)}`;
  };
}

describe("lesson templates", () => {
  it("has a name and a line for each, and no two with the same id", () => {
    const ids = LESSON_TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const template of LESSON_TEMPLATES) {
      expect(template.name.trim()).not.toBe("");
      expect(template.line.trim()).not.toBe("");
    }
  });

  it.each(LESSON_TEMPLATES)("$id is a page the API will take", (template) => {
    const blocks = blocksOfTemplate(template, counter());
    const page = PageContentSchema.parse({ type: "PAGE", blocks });

    expect(page.blocks).toHaveLength(template.steps.length);
    expect(new Set(page.blocks.map((block) => block.id)).size).toBe(page.blocks.length);
  });

  it.each(LESSON_TEMPLATES)(
    "$id cannot be published as it came: the checklist has something to ask for",
    (template) => {
      const blocks = blocksOfTemplate(template, counter());

      expect(firstUnfinishedBlock({ type: "PAGE", blocks })).toBe(blocks[0]?.id);
      // Everything but a heading and a rule is still to fill in.
      for (const block of blocks) {
        const heading = block.kind === "TEXT" && block.html.startsWith("<h2>");
        expect(isPlaceholderBlock(block)).toBe(!heading);
      }
    },
  );

  it.each(LESSON_TEMPLATES)("$id is a lesson somebody has started", (template) => {
    const blocks = blocksOfTemplate(template, counter());

    // More than the one stand-in text block, so it opens in the editor.
    expect(isUnstartedPage({ type: "PAGE", blocks })).toBe(false);
    // And on one screen: a template does not decide where learners press Continue.
    expect(blocks.some((block) => block.kind === "CONTINUE")).toBe(false);
    expect(editorPartsOf(blocks).every((part) => part.opener === null)).toBe(true);
  });

  it("gives each block the style its step asks for", () => {
    const byId = Object.fromEntries(
      LESSON_TEMPLATES.map((template) => [
        template.id,
        blocksOfTemplate(template, counter()),
      ]),
    );

    expect(byId["how-to"]).toContainEqual(
      expect.objectContaining({ kind: "TEXT", style: "TIP" }),
    );
    expect(byId["how-to"]).toContainEqual(
      expect.objectContaining({ kind: "LIST", style: "CHECKLIST" }),
    );
    expect(byId.policy).toContainEqual(
      expect.objectContaining({ kind: "TABS", layout: "ACCORDION" }),
    );
    expect(byId.terms).toContainEqual(
      expect.objectContaining({ kind: "FLASHCARDS", layout: "STACK" }),
    );
    expect(byId.explainer).toContainEqual(
      expect.objectContaining({ kind: "TEXT", html: "<h2>Key points</h2>" }),
    );
  });

  it("reads as what it leads with, as any page does", () => {
    const lead = (id: string) => {
      const template = LESSON_TEMPLATES.find((candidate) => candidate.id === id);
      if (!template) throw new Error(`no template ${id}`);
      return leadTypeOf({ type: "PAGE", blocks: blocksOfTemplate(template, counter()) });
    };

    expect(lead("explainer")).toBe("TEXT");
    expect(lead("video-lesson")).toBe("VIDEO");
    expect(lead("policy")).toBe("PDF");
  });

  it("lists a template's kinds once each, in order, a heading as text", () => {
    const template = LESSON_TEMPLATES.find((candidate) => candidate.id === "explainer");
    if (!template) throw new Error("no explainer");

    expect(kindsOfTemplate(template)).toEqual(["TEXT", "IMAGE", "LIST", "QUESTION"]);
  });
});
