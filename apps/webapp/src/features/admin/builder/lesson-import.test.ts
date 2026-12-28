// @vitest-environment node
import { describe, expect, it } from "vitest";
import { IMPORT_MAX_BYTES } from "@corelearn/contracts";

import {
  IMPORT_ACCEPT,
  IMPORT_HINT,
  importNotice,
  importProblem,
  titleAfterImport,
} from "./lesson-import";

/**
 * Importing a document into a lesson (DECISIONS 305): what is refused before
 * anything is sent, whose title the lesson ends up with, and what the author
 * is told came across.
 */

describe("a file chosen to import", () => {
  it("may be a Word document or a PDF, whatever the case of its name", () => {
    expect(importProblem({ name: "Handbook.DOCX", size: 2048 })).toBeNull();
    expect(importProblem({ name: "guide.pdf", size: 2048 })).toBeNull();
    expect(IMPORT_ACCEPT).toBe(".docx,.pdf");
  });

  it("is refused in the API's words when it is anything else", () => {
    const sentence =
      "A lesson can be started from DOCX or PDF files. Save the document as one of those and try again.";
    expect(importProblem({ name: "slides.pptx", size: 2048 })).toBe(sentence);
    // The old Word format is not the new one.
    expect(importProblem({ name: "handbook.doc", size: 2048 })).toBe(sentence);
    expect(importProblem({ name: "no-extension", size: 2048 })).toBe(sentence);
  });

  it("is refused when it is empty", () => {
    expect(importProblem({ name: "guide.pdf", size: 0 })).toBe("That file is empty.");
  });

  it("has the limit of its own kind: a PDF may be larger than a Word document", () => {
    const between = IMPORT_MAX_BYTES[".docx"] + 1;

    expect(importProblem({ name: "big.pdf", size: between })).toBeNull();
    expect(importProblem({ name: "big.docx", size: between })).toBe(
      "That Word document is over 20MB, which is the limit for importing one.",
    );
    expect(importProblem({ name: "huge.pdf", size: 64 * 1024 * 1024 })).toBe(
      "That PDF is over 50MB, which is the limit for importing one.",
    );
  });

  it("says both limits under the button", () => {
    expect(IMPORT_HINT).toBe("A Word document (DOCX, up to 20MB) or a PDF (up to 50MB).");
  });
});

describe("the lesson's title after an import", () => {
  it("is the document's when the lesson still has the title it was made with", () => {
    expect(titleAfterImport("New lesson", "Staff handbook")).toBe("Staff handbook");
    expect(titleAfterImport("  New lesson ", "Staff handbook")).toBe("Staff handbook");
    expect(titleAfterImport("", "Staff handbook")).toBe("Staff handbook");
  });

  it("stays the author's when they have already named the lesson", () => {
    expect(titleAfterImport("Induction, day one", "draft-v3")).toBe("Induction, day one");
  });
});

describe("what the author is told came across", () => {
  it("names the file and says it is not saved yet", () => {
    expect(importNotice("guide.pdf", { imagesLeftOut: 0, tablesAsText: 0 })).toBe(
      '"guide.pdf" is in the lesson. Check it over, then save.',
    );
  });

  it("counts the pictures left out and the tables that became text", () => {
    expect(importNotice("handbook.docx", { imagesLeftOut: 1, tablesAsText: 1 })).toBe(
      '"handbook.docx" is in the lesson. Its 1 picture was left out; add it as an image block. Its 1 table is now a line of text for each row. Check it over, then save.',
    );
    expect(importNotice("handbook.docx", { imagesLeftOut: 3, tablesAsText: 2 })).toBe(
      '"handbook.docx" is in the lesson. Its 3 pictures were left out; add the ones you want as image blocks. Its 2 tables are now a line of text for each row. Check it over, then save.',
    );
  });
});
