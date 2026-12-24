// @vitest-environment node
import { describe, expect, it } from "vitest";

import { MockConfigStore } from "./config";
import { MockApiClient } from "./mock-client";

/**
 * Importing a document in the demo (DECISIONS 303): a PDF becomes a draft
 * course of one lesson, as on the API; a Word document is refused with a
 * sentence, because the demo has no .docx reader.
 */

function client() {
  const config = new MockConfigStore({
    persona: "ADMIN",
    latency: "fast",
    failNextRequest: false,
    emptyMode: false,
  });
  return new MockApiClient(config);
}

describe("importing a document in the demo", () => {
  it("makes a draft course of one PDF lesson", async () => {
    const api = client();
    const { course } = await api.courses.importDocument(
      {},
      new File(["%PDF-1.7"], "Fire_safety guide.pdf", { type: "application/pdf" }),
    );

    expect(course.title).toBe("Fire safety guide");
    expect(course.category).toBe("General");
    expect(course.status).toBe("DRAFT");
    const lesson = course.sections[0]?.units[0];
    expect(lesson?.type).toBe("PDF");
    const block = lesson?.content.type === "PAGE" ? lesson.content.blocks[0] : undefined;
    expect(block?.kind).toBe("PDF");
  });

  it("takes the title and category it is given", async () => {
    const { course } = await client().courses.importDocument(
      { title: "Induction", category: "Onboarding" },
      new File(["%PDF-1.7"], "x.pdf", { type: "application/pdf" }),
    );
    expect(course.title).toBe("Induction");
    expect(course.category).toBe("Onboarding");
  });

  it("says plainly that it cannot read a Word document", async () => {
    await expect(
      client().courses.importDocument({}, new File(["PK"], "handbook.docx")),
    ).rejects.toThrow("The demo cannot read Word documents");
  });

  it("refuses other kinds of file in the API's words", async () => {
    await expect(
      client().courses.importDocument({}, new File(["x"], "slides.pptx")),
    ).rejects.toThrow("A course can be started from DOCX or PDF files.");
  });
});
