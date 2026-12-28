import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { sanitizeRichText } from "../../common/rich-text.js";
import { docx, para } from "../../test/docx-builder.js";
import { readDocx } from "./docx.js";
import { titleFromFileName } from "./received-document.js";
import { splitLesson } from "./split.js";

/**
 * A document as one lesson, without the database: how it is divided into the
 * sections that become text blocks. DECISIONS 305. Reading the .docx and
 * guarding the archive are in course-import.test.ts, which this shares; the
 * endpoint is in lesson-import.integration.test.ts.
 */

const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)));

async function lesson(buffer: Buffer, maxSections = 40) {
  const { html, imagesLeftOut } = await readDocx(buffer);
  const split = splitLesson(html, { fallbackTitle: "From the file name", maxSections });
  return {
    ...split,
    imagesLeftOut,
    sections: split.sections.map((section) => sanitizeRichText(section)),
  };
}

describe("the sample Word document, as one lesson", () => {
  it("is named by its Title and divided at its Heading 1s, each kept as a heading", async () => {
    const result = await lesson(fixture("staff-handbook.docx"));

    expect(result.title).toBe("Staff handbook");
    expect(result.sections).toHaveLength(3);
    expect(result.sections[0]).toBe(
      "<p>Welcome to the team. This handbook is what you need for your first month.</p>",
    );
    expect(result.sections[1]).toMatch(/^<h1>Your first week<\/h1>/);
    expect(result.sections[2]).toMatch(/^<h1>Health and safety<\/h1>/);
    expect(result.imagesLeftOut).toBe(1);
    expect(result.tablesAsText).toBe(1);
  });

  it("keeps the deeper headings, lists, bold, links and table rows inside their section", async () => {
    const result = await lesson(fixture("staff-handbook.docx"));
    const week = result.sections[1] ?? "";

    expect(week).toContain("<h2>Before you arrive</h2>");
    expect(week).toContain("<h3>Lunch</h3>");
    expect(week).toContain("<ul><li>Your laptop</li><li>A badge</li></ul>");
    expect(week).toContain("<strong>Bring photo ID.</strong>");
    expect(week).toContain('<a href="https://example.com/map">');
    expect(result.sections[2]).toContain(
      "<p>Who · When</p><p>Your manager · The same day</p>",
    );
  });

  it("drops none of the document's words", async () => {
    const result = await lesson(fixture("staff-handbook.docx"));
    const words = result.sections.join(" ").replace(/<[^>]*>/g, " ");

    for (const phrase of [
      "Welcome to the team",
      "Your manager will email you",
      "The canteen is open",
      "Safety is everyone's job",
      "leave by the nearest exit",
      "The same day",
    ]) {
      expect(words).toContain(phrase);
    }
  });
});

describe("dividing a lesson at its headings", () => {
  it("names the lesson from a lone first heading and divides by the level under it", async () => {
    const result = await lesson(
      docx([
        para.heading(1, "Fire safety"),
        para.text("Why it matters."),
        para.heading(2, "Alarms"),
        para.text("A"),
        para.heading(2, "Exits"),
        para.text("B"),
      ]),
    );

    expect(result.title).toBe("Fire safety");
    expect(result.sections).toEqual([
      "<p>Why it matters.</p>",
      "<h2>Alarms</h2><p>A</p>",
      "<h2>Exits</h2><p>B</p>",
    ]);
  });

  it("is one section when the document has no headings, named from the file", async () => {
    const result = await lesson(docx([para.text("Just text."), para.text("More.")]));

    expect(result.title).toBe("From the file name");
    expect(result.sections).toEqual(["<p>Just text.</p><p>More.</p>"]);
  });

  it("keeps a heading with nothing under it, as a section of its own", async () => {
    const result = await lesson(
      docx([para.heading(2, "One"), para.heading(2, "Two"), para.text("b")]),
    );

    expect(result.sections).toEqual(["<h2>One</h2>", "<h2>Two</h2><p>b</p>"]);
  });

  it("keeps the rest of a long document together in the last section", async () => {
    const paragraphs = Array.from({ length: 6 }, (_, at) => [
      para.heading(2, `Part ${String(at + 1)}`),
      para.text(`Text ${String(at + 1)}`),
    ]).flat();
    const result = await lesson(docx(paragraphs), 4);

    expect(result.sections).toHaveLength(4);
    expect(result.sections[3]).toBe(
      "<h2>Part 4</h2><p>Text 4</p><h2>Part 5</h2><p>Text 5</p><h2>Part 6</h2><p>Text 6</p>",
    );
  });

  it("has no sections for a document with nothing in it", async () => {
    expect((await lesson(docx([]))).sections).toEqual([]);
    // A title alone names the lesson and leaves nothing to put in it.
    const titled = await lesson(docx([para.title("Only a title")]));
    expect(titled.title).toBe("Only a title");
    expect(titled.sections).toEqual([]);
  });
});

describe("a lesson's title from a file name", () => {
  it("has its own stand-in when the name is only an extension", () => {
    expect(titleFromFileName(".docx", "Imported lesson")).toBe("Imported lesson");
    expect(titleFromFileName("fire_safety.pdf", "Imported lesson")).toBe("fire safety");
  });
});
