import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import mammoth from "mammoth";
import { describe, expect, it } from "vitest";

import { sanitizeRichText } from "../../common/rich-text.js";
import {
  TINY_PNG,
  docx,
  para,
  pdf,
  zip,
  type ZipEntry,
} from "../../test/docx-builder.js";
import { titleFromFileName } from "./received-document.js";
import { readDocx } from "./docx.js";
import { PdfPageCounter } from "./pdf-pages.js";
import { splitDocument } from "./split.js";
import { ArchiveRefused, repackArchive } from "./zip-guard.js";

/**
 * Importing a document, without the database: reading a .docx, splitting it
 * at its headings, guarding the archive, and counting a PDF's pages.
 * The endpoint itself is in course-import.integration.test.ts.
 */

const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)));

async function outline(buffer: Buffer, fallbackTitle = "From the file name") {
  const { html, imagesLeftOut } = await readDocx(buffer);
  const split = splitDocument(html, { fallbackTitle });
  return {
    ...split,
    imagesLeftOut,
    shape: split.modules.map((module) => ({
      module: module.title,
      lessons: module.lessons.map((lesson) => lesson.title),
    })),
  };
}

describe("the sample Word document", () => {
  it("becomes a course named by its Title, a module per Heading 1 and a lesson per Heading 2", async () => {
    const result = await outline(fixture("staff-handbook.docx"));

    expect(result.title).toBe("Staff handbook");
    expect(result.shape).toEqual([
      { module: "Introduction", lessons: ["Introduction"] },
      { module: "Your first week", lessons: ["Before you arrive", "On the day"] },
      {
        module: "Health and safety",
        lessons: ["Health and safety", "Fire drills", "Reporting"],
      },
    ]);
    expect(result.imagesLeftOut).toBe(1);
    expect(result.tablesAsText).toBe(1);
  });

  it("keeps deeper headings, lists, bold and links inside their lesson, and the sanitiser keeps them too", async () => {
    const result = await outline(fixture("staff-handbook.docx"));
    const day = result.modules[1]?.lessons[1];
    const html = sanitizeRichText(day?.html ?? "");

    expect(html).toContain("<h3>Lunch</h3>");
    expect(html).toContain("<ul><li>Your laptop</li><li>A badge</li></ul>");
    expect(html).toContain("<strong>Bring photo ID.</strong>");
    expect(html).toContain('<a href="https://example.com/map">');
  });

  it("turns a table into a line per row", async () => {
    const result = await outline(fixture("staff-handbook.docx"));
    const reporting = result.modules[2]?.lessons[2];

    expect(sanitizeRichText(reporting?.html ?? "")).toBe(
      "<p>Who · When</p><p>Your manager · The same day</p>",
    );
  });
});

describe("splitting at headings", () => {
  it("names the course from a lone first heading, and splits by the level under it", async () => {
    const result = await outline(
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
    expect(result.shape).toEqual([
      { module: "Module 1", lessons: ["Introduction", "Alarms", "Exits"] },
    ]);
  });

  it("makes each heading a lesson in one module when there is one level", async () => {
    const result = await outline(
      docx([
        para.heading(2, "One"),
        para.text("a"),
        para.heading(2, "Two"),
        para.text("b"),
      ]),
    );

    expect(result.title).toBe("From the file name");
    expect(result.shape).toEqual([{ module: "Module 1", lessons: ["One", "Two"] }]);
  });

  it("makes a document with no headings one lesson, named as the course", async () => {
    const result = await outline(docx([para.text("Just text."), para.text("More.")]));

    expect(result.shape).toEqual([
      { module: "Module 1", lessons: ["From the file name"] },
    ]);
    expect(result.modules[0]?.lessons[0]?.html).toBe("<p>Just text.</p><p>More.</p>");
  });

  it("gives a heading with nothing under it a lesson to write in", async () => {
    const result = await outline(
      docx([
        para.heading(1, "Part A"),
        para.heading(2, "Empty lesson"),
        para.heading(1, "Part B"),
      ]),
    );

    expect(result.shape).toEqual([
      { module: "Part A", lessons: ["Empty lesson"] },
      { module: "Part B", lessons: ["Part B"] },
    ]);
    expect(result.modules[0]?.lessons[0]?.html).toBe("");
  });

  it("still makes a course of an empty document", async () => {
    const result = await outline(docx([]));
    expect(result.shape).toEqual([
      { module: "Module 1", lessons: ["From the file name"] },
    ]);
  });

  it("ignores empty headings, and cuts a long title to 200 characters", async () => {
    const long = "A".repeat(300);
    const result = await outline(
      docx([
        para.heading(1, " "),
        para.heading(2, long),
        para.text("x"),
        para.heading(2, "B"),
      ]),
    );

    const first = result.modules[0]?.lessons[0]?.title ?? "";
    expect(first.length).toBe(200);
    expect(first.endsWith("…")).toBe(true);
    expect(result.shape[0]?.lessons[1]).toBe("B");
  });
});

describe("what the reader is allowed to do", () => {
  it("never unpacks a picture: it is counted and left out", async () => {
    const { html, imagesLeftOut } = await readDocx(
      docx([para.text("Before"), para.picture("rIdPic", "A map"), para.text("After")], {
        relationships: [{ id: "rIdPic", type: "image", target: "media/map.png" }],
        // Claims to be huge, and isn't read, so nothing notices.
        extra: [{ name: "word/media/map.png", data: TINY_PNG, store: true }],
      }),
    );

    expect(imagesLeftOut).toBe(1);
    expect(sanitizeRichText(html)).toBe("<p>Before</p><p></p><p>After</p>");
  });

  it("does not follow a linked picture to a file on the server", async () => {
    const { html, imagesLeftOut } = await readDocx(
      docx([para.picture("rIdPic")], {
        relationships: [
          { id: "rIdPic", type: "image", target: "file:///etc/passwd", external: true },
        ],
      }),
    );

    expect(html).not.toContain("root:");
    expect(imagesLeftOut).toBeLessThanOrEqual(1);
  });

  it("makes each table lines of text, once, with a table inside a cell as its text", async () => {
    const inner = para.table([["c", "d"]]);
    const { html } = await readDocx(
      docx([
        `<w:tbl><w:tr><w:tc>${para.text("a")}${inner}</w:tc><w:tc>${para.text("b")}</w:tc></w:tr></w:tbl>`,
        para.table([["e", "f"]]),
      ]),
    );

    const result = splitDocument(html, { fallbackTitle: "Tables" });
    expect(result.tablesAsText).toBe(2);
    expect(result.modules[0]?.lessons[0]?.html).toBe(
      "<p>acd · b</p><p>c · d</p><p>e · f</p>",
    );
  });

  it("drops script and event handlers that a document's links might carry", async () => {
    const { html } = await readDocx(
      docx([para.link("Click", "rIdLink")], {
        relationships: [
          {
            id: "rIdLink",
            type: "hyperlink",
            target: "javascript:alert(1)",
            external: true,
          },
        ],
      }),
    );

    expect(sanitizeRichText(html)).not.toContain("javascript:");
  });
});

describe("the archive guard", () => {
  /** A document whose main part is `name`, reached the way Word says it is. */
  const pointingAt = (name: string, body: ZipEntry) =>
    zip([
      {
        name: "_rels/.rels",
        data: `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="${name}"/></Relationships>`,
      },
      body,
    ]);

  it("passes on a document's XML and nothing else", async () => {
    const archive = repackArchive(
      docx([para.text("Hello")], {
        extra: [
          { name: "word/media/map.png", data: TINY_PNG },
          { name: "mammoth/style-map", data: "p => h1" },
        ],
      }),
    );

    // Uncompressed, so what is in it can be read straight from the bytes.
    expect(archive.includes("Hello")).toBe(true);
    expect(archive.includes("word/media/map.png")).toBe(false);
    expect(archive.includes("mammoth/style-map")).toBe(false);
    expect((await readDocx(archive)).html).toBe("<p>Hello</p>");
  });

  it("refuses a document whose text is in a file the guard does not measure", async () => {
    const upload = pointingAt("word/document.bin", {
      name: "word/document.bin",
      data: `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${para.text("Hidden")}</w:body></w:document>`,
    });
    expect((await mammoth.convertToHtml({ buffer: upload })).value).toBe("<p>Hidden</p>");
    await expect(readDocx(upload)).rejects.toThrow(/main document part/);
  });

  it("reads the archive it measured, not another in the same file", async () => {
    // A second archive in the gap before the end record, which JSZip would
    // read in place of the first: it moves every offset along by the gap.
    const hidden = docx([para.text("Hidden")]);
    const hiddenEnd = hidden.length - 22;
    const hiddenDirectory = hidden.subarray(
      hidden.readUInt32LE(hiddenEnd + 16),
      hiddenEnd,
    );

    const seen = docx([para.text("Seen!!")]);
    const seenEnd = seen.length - 22;
    const seenDirectory = seen.subarray(seen.readUInt32LE(seenEnd + 16), seenEnd);
    expect(hiddenDirectory.length).toBe(seenDirectory.length);

    const gap = hiddenEnd;
    const shifted = Buffer.from(hidden.subarray(0, hiddenEnd));
    const directoryAt = hidden.readUInt32LE(hiddenEnd + 16);
    for (let at = directoryAt; at < hiddenEnd;) {
      shifted.writeUInt32LE(shifted.readUInt32LE(at + 42) + seenEnd - gap, at + 42);
      at += 46 + shifted.readUInt16LE(at + 28);
    }
    const both = Buffer.concat([
      seen.subarray(0, seenEnd),
      shifted,
      seen.subarray(seenEnd),
    ]);

    expect((await mammoth.convertToHtml({ buffer: both })).value).toBe("<p>Hidden</p>");
    expect((await readDocx(both)).html).toBe("<p>Seen!!</p>");
  });

  it("refuses files that overlap, before unpacking any", () => {
    const archive = zip([{ name: "a.xml", data: Buffer.alloc(200, 0x20), store: true }]);
    const end = archive.length - 22;
    const directory = archive.subarray(archive.readUInt32LE(end + 16), end);
    const copies = 20;
    const trailer = Buffer.from(archive.subarray(end));
    trailer.writeUInt16LE(copies, 10);
    trailer.writeUInt32LE(directory.length * copies, 12);
    const overlapping = Buffer.concat([
      archive.subarray(0, end - directory.length),
      ...Array.from({ length: copies }, () => directory),
      trailer,
    ]);

    expect(() => repackArchive(overlapping)).toThrow(/could not be opened/);
  });

  it("refuses XML that unpacks past the limit, whatever size the zip claims", () => {
    // 10MB of one character packs to about 10KB, and claims to be 100 bytes.
    const bomb = zip([
      {
        name: "word/document.xml",
        data: Buffer.alloc(10 * 1024 * 1024, 0x20),
        claimedSize: 100,
      },
    ]);

    expect(() => {
      repackArchive(bomb, { maxEntries: 10, maxXmlBytes: 1024 * 1024 });
    }).toThrow(ArchiveRefused);
    expect(() => {
      repackArchive(bomb, { maxEntries: 10, maxXmlBytes: 1024 * 1024 });
    }).toThrow(/too large/);
  });

  it("counts every XML part toward one budget", () => {
    const parts = Array.from({ length: 5 }, (_, i) => ({
      name: `word/part${String(i)}.xml`,
      data: Buffer.alloc(300 * 1024, 0x20),
    }));
    expect(() => {
      repackArchive(zip(parts), { maxEntries: 10, maxXmlBytes: 1024 * 1024 });
    }).toThrow(/too large/);
  });

  it("does not unpack pictures, which nothing reads", () => {
    const archive = zip([
      { name: "word/media/huge.png", data: Buffer.alloc(5 * 1024 * 1024, 0) },
    ]);
    expect(() => {
      repackArchive(archive, { maxEntries: 10, maxXmlBytes: 1024 });
    }).not.toThrow();
  });

  it("refuses an archive of too many files", () => {
    const many = zip(
      Array.from({ length: 30 }, (_, i) => ({ name: `f${String(i)}.xml`, data: "x" })),
    );
    expect(() => {
      repackArchive(many, { maxEntries: 20, maxXmlBytes: 1024 });
    }).toThrow(/too many files/);
  });

  it("refuses a password-protected document", () => {
    const locked = zip([{ name: "word/document.xml", data: "x", encrypted: true }]);
    expect(() => {
      repackArchive(locked);
    }).toThrow(/password/);
  });

  it("refuses what is not a zip at all, or is cut short", () => {
    expect(() => {
      repackArchive(Buffer.from("PK\u0003\u0004 not really"));
    }).toThrow(/could not be opened/);

    const whole = docx([para.text("Hello")]);
    expect(() => {
      repackArchive(whole.subarray(0, whole.length - 30));
    }).toThrow(ArchiveRefused);
  });
});

describe("counting a PDF's pages", () => {
  const count = (buffer: Buffer, chunkSize: number) => {
    const counter = new PdfPageCounter();
    for (let at = 0; at < buffer.length; at += chunkSize) {
      counter.push(buffer.subarray(at, at + chunkSize));
    }
    return counter.pages;
  };

  it("counts pages and not the page tree, however the bytes are cut", () => {
    const three = pdf(3);
    for (const size of [1, 2, 3, 7, 64, 100_000]) {
      expect(count(three, size)).toBe(3);
    }
  });

  it("counts the sample PDF", () => {
    expect(count(fixture("two-page-guide.pdf"), 16)).toBe(2);
  });

  it("says 1 when the pages are hidden in compressed streams", () => {
    expect(count(Buffer.from("%PDF-1.7\n1 0 obj << /Type /ObjStm >> endobj\n"), 8)).toBe(
      1,
    );
  });

  it("counts a mark that ends the file", () => {
    expect(count(Buffer.from("/Type /Page"), 4)).toBe(1);
    expect(count(Buffer.from("/Type /Pages"), 4)).toBe(1);
  });
});

describe("a title from a file name", () => {
  it.each([
    ["fire_safety-2026.docx", "fire safety-2026"],
    ["Handbook.PDF", "Handbook"],
    [".docx", "Imported course"],
    ["a__b   c.docx", "a b c"],
  ])("%s → %s", (name, title) => {
    expect(titleFromFileName(name)).toBe(title);
  });
});
