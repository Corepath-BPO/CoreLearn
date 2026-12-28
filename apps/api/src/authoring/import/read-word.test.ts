import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { docx, para } from "../../test/docx-builder.js";
import { WORD_LIMITS, readWord } from "./read-word.js";

/**
 * A Word document read in its own thread, and what happens at its limits.
 * What the thread does with the document is in course-import.test.ts and
 * lesson-import.test.ts. DECISIONS 307.
 */

const handbook = readFileSync(
  fileURLToPath(new URL("./fixtures/staff-handbook.docx", import.meta.url)),
);
/** 7MB of short, formatted paragraphs: under the XML limit, and slow to read. */
const heavy = () => docx([(para.heading(2, "Ab") + para.bold("cd")).repeat(7 * 4_500)]);

describe("reading a Word document", () => {
  it("reads one as a course and as a lesson", async () => {
    const course = await readWord("course", handbook, "Untitled");
    expect(course.title).toBe("Staff handbook");
    expect(course.modules.length).toBeGreaterThan(1);
    expect(course.imagesLeftOut).toBe(1);

    const lesson = await readWord("lesson", handbook, "Untitled");
    expect(lesson.title).toBe("Staff handbook");
    expect(lesson.sections).toHaveLength(3);
  });

  it("returns HTML that has been cleaned", async () => {
    const bad = docx([para.link("Click", "rIdBad")], {
      relationships: [
        {
          id: "rIdBad",
          type: "hyperlink",
          target: "javascript:alert(1)",
          external: true,
        },
      ],
    });
    const lesson = await readWord("lesson", bad, "Untitled");
    expect(lesson.sections).toEqual(["<p><a>Click</a></p>"]);
    const course = await readWord("course", bad, "Untitled");
    expect(course.modules[0]?.lessons[0]?.html).toBe("<p><a>Click</a></p>");
  });

  it("passes on why a document was refused", async () => {
    const headings = Array.from({ length: 101 }, (_, i) =>
      para.heading(1, `L${String(i)}`),
    );
    await expect(readWord("course", docx(headings), "Untitled")).rejects.toThrow(
      /101 lessons/,
    );
    await expect(readWord("course", Buffer.from("no"), "Untitled")).rejects.toThrow(
      /could not be read as a Word document/,
    );
  });

  it("refuses a document that needs too much memory, and reads the next", async () => {
    await expect(
      readWord("lesson", heavy(), "Untitled", { ...WORD_LIMITS, heapMb: 64 }),
    ).rejects.toThrow(/too large to import/);

    expect((await readWord("lesson", handbook, "Untitled")).title).toBe("Staff handbook");
  });

  it("refuses a document that takes too long, and reads the next", async () => {
    await expect(
      readWord("lesson", heavy(), "Untitled", { ...WORD_LIMITS, timeoutMs: 1_000 }),
    ).rejects.toThrow(/too large to import/);

    expect((await readWord("lesson", handbook, "Untitled")).title).toBe("Staff handbook");
  });

  it("leaves the rest of the API free while it reads", async () => {
    let longest = 0;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      longest = Math.max(longest, now - last);
      last = now;
    }, 5);

    const upload = heavy();
    last = performance.now();
    longest = 0;
    await readWord("lesson", upload, "Untitled").catch(() => undefined);
    clearInterval(timer);

    // Splitting this document on the main thread held it for seconds.
    expect(longest).toBeLessThan(500);
  });

  it("turns documents away when too many are waiting, then takes them again", async () => {
    const limits = { ...WORD_LIMITS, queue: 2 };
    const first = readWord("lesson", handbook, "Untitled", limits);
    const second = readWord("lesson", handbook, "Untitled", limits);
    await expect(readWord("lesson", handbook, "Untitled", limits)).rejects.toThrow(
      /Try again in a minute/,
    );

    await Promise.all([first, second]);
    expect((await readWord("lesson", handbook, "Untitled", limits)).title).toBe(
      "Staff handbook",
    );
  });
});
