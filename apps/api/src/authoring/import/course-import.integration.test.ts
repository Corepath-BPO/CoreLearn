import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { ImportedCourseSchema, TEXT_PLACEHOLDER_HTML } from "@corelearn/contracts";

import { type MemoryObjectStore, OBJECT_STORE } from "../../storage/object-store.js";
import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../../test/app-fixture.js";
import { docx, para, zip } from "../../test/docx-builder.js";
import {
  buildLearningFixture,
  type LearningFixture,
} from "../../test/learning-fixture.js";

/**
 * POST /courses/import: a Word document or a PDF in, a draft course out.
 * DECISIONS 303. The reading and splitting rules are in course-import.test.ts;
 * this is the endpoint — who may, what is made, and what is refused.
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

function importFile(cookie: string, name: string, bytes: Buffer, query = "") {
  return api()
    .post(`/api/v1/courses/import${query}`)
    .set("Cookie", cookie)
    .attach("file", bytes, name);
}

const courseCount = () =>
  fixture.owner.course.count({ where: { tenantId: fixture.tenantId } });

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

describe("importing a Word document", () => {
  it("makes a draft course of the sample, split at its headings and cleaned", async () => {
    const response = await importFile(
      instructor,
      "staff-handbook.docx",
      fixtureFile("staff-handbook.docx"),
    ).expect(201);

    const { course, imagesLeftOut, tablesAsText } = ImportedCourseSchema.parse(
      response.body,
    );

    expect(course.title).toBe("Staff handbook");
    expect(course.category).toBe("General");
    // An ordinary new course: a draft, not in the catalogue, nothing published.
    expect(course.status).toBe("DRAFT");
    expect(course.visibility).toBe("ASSIGNED_ONLY");
    expect(imagesLeftOut).toBe(1);
    expect(tablesAsText).toBe(1);

    expect(
      course.sections.map((section) => ({
        module: section.title,
        lessons: section.units.map((unit) => unit.title),
      })),
    ).toEqual([
      { module: "Introduction", lessons: ["Introduction"] },
      { module: "Your first week", lessons: ["Before you arrive", "On the day"] },
      {
        module: "Health and safety",
        lessons: ["Health and safety", "Fire drills", "Reporting"],
      },
    ]);
    expect(course.unitCount).toBe(6);

    const day = course.sections[1]?.units[1];
    expect(day?.type).toBe("TEXT");
    expect(day?.completionCriteria).toEqual({ kind: "REACHED_END" });
    expect(day?.content.type).toBe("PAGE");
    if (day?.content.type !== "PAGE") return;
    const block = day.content.blocks[0];
    expect(block?.kind).toBe("TEXT");
    if (block?.kind !== "TEXT") return;
    expect(block.html).toContain("<h3>Lunch</h3>");
    expect(block.html).toContain("<ul><li>Your laptop</li><li>A badge</li></ul>");
    // A new-tab link is made safe the way the sanitiser always does.
    expect(block.html).toContain('href="https://example.com/map"');
  });

  it("is the importer's to edit, as a course they made is", async () => {
    const response = await importFile(
      instructor,
      "notes.docx",
      docx([para.text("Hello.")]),
    ).expect(201);
    const { course } = ImportedCourseSchema.parse(response.body);

    expect(course.title).toBe("notes");
    expect(course.sections[0]?.units[0]?.title).toBe("notes");
    await api()
      .patch(`/api/v1/courses/id/${course.id}`)
      .set("Cookie", instructor)
      .send({ title: "Notes, renamed" })
      .expect(200);
  });

  it("takes the title and category from the query when given", async () => {
    const response = await importFile(
      admin,
      "draft-v3.docx",
      docx([para.heading(1, "A"), para.text("a")]),
      "?title=Induction&category=Onboarding",
    ).expect(201);
    const { course } = ImportedCourseSchema.parse(response.body);

    expect(course.title).toBe("Induction");
    expect(course.category).toBe("Onboarding");
  });

  it("gives an empty lesson the stand-in text the publish check looks for", async () => {
    const response = await importFile(
      admin,
      "outline.docx",
      docx([para.heading(1, "One"), para.heading(1, "Two"), para.text("Two's text")]),
    ).expect(201);
    const { course } = ImportedCourseSchema.parse(response.body);
    const empty = course.sections[0]?.units[0]?.content;

    expect(
      empty?.type === "PAGE" && empty.blocks[0]?.kind === "TEXT" && empty.blocks[0].html,
    ).toBe(TEXT_PLACEHOLDER_HTML);
  });

  it("refuses a document that would be more modules than a course can hold, and makes nothing", async () => {
    const before = await courseCount();
    const headings = Array.from({ length: 51 }, (_, i) => [
      para.heading(1, `Module ${String(i)}`),
      para.heading(2, "Lesson"),
    ]).flat();

    const response = await importFile(admin, "big.docx", docx(headings)).expect(422);

    expect(response.body.message).toContain("51 modules");
    expect(await courseCount()).toBe(before);
  });

  it("refuses an archive that unpacks too large, and makes nothing", async () => {
    const before = await courseCount();
    const bomb = zip([
      {
        name: "word/document.xml",
        data: Buffer.alloc(64 * 1024 * 1024, 0x20),
        claimedSize: 10,
      },
    ]);

    const response = await importFile(admin, "bomb.docx", bomb).expect(422);

    expect(response.body.message).toContain("too large to import");
    expect(await courseCount()).toBe(before);
  });

  it("refuses a .docx that is not one", async () => {
    const response = await importFile(
      admin,
      "report.docx",
      Buffer.from("%PDF-1.7\nnot a word document"),
    ).expect(422);
    expect(response.body.message).toContain("is named .docx but is not one");
  });

  it("refuses a zip that is not a Word document", async () => {
    const response = await importFile(
      admin,
      "photos.docx",
      zip([{ name: "photo.txt", data: "hello" }]),
    ).expect(422);
    expect(response.body.message).toContain("could not be read as a Word document");
  });
});

describe("importing a PDF", () => {
  it("keeps the PDF and makes a course of one lesson showing it", async () => {
    const bytes = fixtureFile("two-page-guide.pdf");
    const response = await importFile(instructor, "Two-page guide.pdf", bytes).expect(
      201,
    );
    const { course } = ImportedCourseSchema.parse(response.body);

    expect(course.title).toBe("Two-page guide");
    expect(course.status).toBe("DRAFT");
    expect(course.sections).toHaveLength(1);
    const lesson = course.sections[0]?.units[0];
    expect(lesson?.title).toBe("Two-page guide");
    expect(lesson?.type).toBe("PDF");
    expect(lesson?.estimatedMinutes).toBe(4);

    const block = lesson?.content.type === "PAGE" ? lesson.content.blocks[0] : undefined;
    expect(block?.kind).toBe("PDF");
    if (block?.kind !== "PDF") return;
    expect(block.pageCount).toBe(2);

    // Stored as this organisation's lesson PDF, like any upload.
    const fileId = block.fileUrl.split("/").at(-1) ?? "";
    const row = await fixture.owner.storedFile.findUniqueOrThrow({
      where: { id: fileId },
    });
    expect(row.purpose).toBe("LESSON_PDF");
    expect(row.tenantId).toBe(fixture.tenantId);
    expect(row.sizeBytes).toBe(bytes.length);
    expect(store.objects.get(row.key)?.bytes.equals(bytes)).toBe(true);
  });
});

describe("who may import, and what", () => {
  it("is for people who can make courses: a learner cannot", async () => {
    await importFile(learner, "notes.docx", docx([para.text("x")])).expect(403);
  });

  it("takes Word documents and PDFs only, and says so", async () => {
    const response = await importFile(admin, "slides.pptx", zip([])).expect(422);
    expect(response.body.message).toBe(
      "A course can be started from DOCX or PDF files. Save the document as one of those and try again.",
    );
  });

  it("needs a file", async () => {
    await api()
      .post("/api/v1/courses/import")
      .set("Cookie", admin)
      .field("note", "no file here")
      .expect(422);
  });
});
