import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { CourseDetailSchema, ImportedLessonSchema } from "@corelearn/contracts";

import { type MemoryObjectStore, OBJECT_STORE } from "../../storage/object-store.js";
import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../../test/app-fixture.js";
import { TINY_PNG, docx, para, zip } from "../../test/docx-builder.js";
import {
  buildLearningFixture,
  type LearningFixture,
} from "../../test/learning-fixture.js";

/**
 * POST /units/import: a Word document or a PDF in, the page for a lesson's
 * editor out. DECISIONS 305. How a document is divided is in
 * lesson-import.test.ts; this is the endpoint: who may, what comes back,
 * that nothing is made of it until it is saved, and what is refused.
 */

let app: INestApplication;
let fixture: LearningFixture;
let store: MemoryObjectStore;
let admin: string;
let instructor: string;
let learner: string;

const fixtureFile = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)));

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    post: (url: string) =>
      agent.post(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
    patch: (url: string) =>
      agent.patch(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

function importFile(cookie: string, name: string, bytes: Buffer) {
  return api()
    .post("/api/v1/units/import")
    .set("Cookie", cookie)
    .attach("file", bytes, name);
}

const counts = async () => ({
  courses: await fixture.owner.course.count({ where: { tenantId: fixture.tenantId } }),
  units: await fixture.owner.unit.count({ where: { tenantId: fixture.tenantId } }),
  files: await fixture.owner.storedFile.count({ where: { tenantId: fixture.tenantId } }),
});

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  store = app.get(OBJECT_STORE);

  admin = await signIn(fixture.adminEmail);
  instructor = await signIn(fixture.instructorEmail);
  learner = await signIn(fixture.learnerEmail);
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

describe("importing a Word document into a lesson", () => {
  it("answers with the sample as a page, a cleaned text block to each section", async () => {
    const before = await counts();
    const response = await importFile(
      instructor,
      "staff-handbook.docx",
      fixtureFile("staff-handbook.docx"),
    ).expect(200);
    const lesson = ImportedLessonSchema.parse(response.body);

    expect(lesson.title).toBe("Staff handbook");
    expect(lesson.estimatedMinutes).toBe(1);
    expect(lesson.imagesLeftOut).toBe(1);
    expect(lesson.tablesAsText).toBe(1);

    expect(lesson.content.blocks.map((block) => block.kind)).toEqual([
      "TEXT",
      "TEXT",
      "TEXT",
    ]);
    const ids = lesson.content.blocks.map((block) => block.id);
    expect(new Set(ids).size).toBe(3);

    const week = lesson.content.blocks[1];
    if (week?.kind !== "TEXT") throw new Error("Expected a text block.");
    expect(week.style).toBe("PLAIN");
    expect(week.html).toMatch(/^<h1>Your first week<\/h1>/);
    expect(week.html).toContain("<ul><li>Your laptop</li><li>A badge</li></ul>");
    expect(week.html).toContain('href="https://example.com/map"');

    // The page for an editor, and nothing else: no course, lesson or file.
    expect(await counts()).toEqual(before);
  });

  it("is a page the lesson then saves as it is, the ordinary way", async () => {
    const imported = ImportedLessonSchema.parse(
      (
        await importFile(
          admin,
          "fire.docx",
          docx([
            para.heading(1, "Alarms"),
            para.text("When it sounds, leave."),
            para.heading(1, "Exits"),
            para.text("Know your nearest."),
          ]),
        ).expect(200)
      ).body,
    );
    expect(imported.title).toBe("fire");

    const saved = CourseDetailSchema.parse(
      (
        await api()
          .patch(`/api/v1/units/${fixture.textUnitId}`)
          .set("Cookie", admin)
          .send({ title: imported.title, content: imported.content })
          .expect(200)
      ).body,
    );
    const unit = saved.sections
      .flatMap((section) => section.units)
      .find((each) => each.id === fixture.textUnitId);

    expect(unit?.title).toBe("fire");
    expect(unit?.type).toBe("TEXT");
    // Already clean, so saving changes nothing in it.
    expect(unit?.content).toEqual(imported.content);
  });

  it("cleans what the document carries: a javascript: link does not come through", async () => {
    const response = await importFile(
      admin,
      "links.docx",
      docx([para.link("Click me", "rIdBad"), para.text("After.")], {
        relationships: [
          {
            id: "rIdBad",
            type: "hyperlink",
            target: "javascript:alert(1)",
            external: true,
          },
        ],
      }),
    ).expect(200);
    const lesson = ImportedLessonSchema.parse(response.body);

    expect(JSON.stringify(lesson.content)).not.toContain("javascript:");
    expect(JSON.stringify(lesson.content)).toContain("Click me");
  });

  it("refuses a document with nothing to bring in, and says pictures are not", async () => {
    const response = await importFile(
      admin,
      "pictures.docx",
      docx([para.title("Site photos"), para.picture("rIdPic", "The yard")], {
        relationships: [{ id: "rIdPic", type: "image", target: "media/yard.png" }],
        extra: [{ name: "word/media/yard.png", data: TINY_PNG, store: true }],
      }),
    ).expect(422);

    expect(response.body.message).toBe(
      "That document has no text in it to import. Pictures are not brought in.",
    );
  });

  it("keeps a document with very many headings to the most blocks a lesson is given", async () => {
    const paragraphs = Array.from({ length: 60 }, (_, at) => [
      para.heading(1, `Part ${String(at + 1)}`),
      para.text(`Text ${String(at + 1)}`),
    ]).flat();
    const lesson = ImportedLessonSchema.parse(
      (await importFile(admin, "long.docx", docx(paragraphs)).expect(200)).body,
    );

    expect(lesson.content.blocks).toHaveLength(40);
    const last = lesson.content.blocks.at(-1);
    expect(last?.kind === "TEXT" && last.html).toContain("Text 60");
  });

  it("refuses an archive that unpacks too large", async () => {
    const bomb = zip([
      {
        name: "word/document.xml",
        data: Buffer.alloc(64 * 1024 * 1024, 0x20),
        claimedSize: 10,
      },
    ]);

    const response = await importFile(admin, "bomb.docx", bomb).expect(422);
    expect(response.body.message).toContain("too large to import");
  });

  it("refuses a .docx that is not one", async () => {
    const response = await importFile(
      admin,
      "report.docx",
      Buffer.from("%PDF-1.7\nnot a word document"),
    ).expect(422);
    expect(response.body.message).toContain("is named .docx but is not one");
  });
});

describe("importing a PDF into a lesson", () => {
  it("keeps the PDF and answers with a page of one block showing it", async () => {
    const before = await counts();
    const bytes = fixtureFile("two-page-guide.pdf");
    const response = await importFile(instructor, "Two-page_guide.pdf", bytes).expect(
      200,
    );
    const lesson = ImportedLessonSchema.parse(response.body);

    expect(lesson.title).toBe("Two-page guide");
    expect(lesson.estimatedMinutes).toBe(4);
    expect(lesson.imagesLeftOut).toBe(0);
    expect(lesson.content.blocks).toHaveLength(1);
    const block = lesson.content.blocks[0];
    if (block?.kind !== "PDF") throw new Error("Expected a PDF block.");
    expect(block.pageCount).toBe(2);
    expect(block.downloadable).toBe(true);

    // Stored as this organisation's lesson PDF, like any upload; no lesson yet.
    const fileId = block.fileUrl.split("/").at(-1) ?? "";
    const row = await fixture.owner.storedFile.findUniqueOrThrow({
      where: { id: fileId },
    });
    expect(row.purpose).toBe("LESSON_PDF");
    expect(row.tenantId).toBe(fixture.tenantId);
    expect(store.objects.get(row.key)?.bytes.equals(bytes)).toBe(true);
    const after = await counts();
    expect(after.files).toBe(before.files + 1);
    expect(after.units).toBe(before.units);
    expect(after.courses).toBe(before.courses);
  });
});

describe("who may import into a lesson, and what", () => {
  it("is for people who write lessons: a learner cannot", async () => {
    await importFile(learner, "notes.docx", docx([para.text("x")])).expect(403);
  });

  it("needs a session", async () => {
    await api()
      .post("/api/v1/units/import")
      .attach("file", docx([para.text("x")]), "notes.docx")
      .expect(401);
  });

  it("takes Word documents and PDFs only, and says so", async () => {
    const response = await importFile(admin, "slides.pptx", zip([])).expect(422);
    expect(response.body.message).toBe(
      "A lesson can be started from DOCX or PDF files. Save the document as one of those and try again.",
    );
  });

  it("needs a file", async () => {
    await api()
      .post("/api/v1/units/import")
      .set("Cookie", admin)
      .field("note", "no file here")
      .expect(422);
  });
});
