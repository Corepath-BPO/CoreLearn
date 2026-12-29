import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request, { type Response } from "supertest";
import { type INestApplication } from "@nestjs/common";
import { StoredFileSchema, SubmissionSchema } from "@corelearn/contracts";

import { MemoryObjectStore, OBJECT_STORE } from "../storage/object-store.js";
import { RequestContext } from "../tenancy/request-context.js";
import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";
import { FilesService } from "./files.service.js";

/**
 * Uploads and downloads, through the API, against the in-memory bucket.
 *
 * The bucket is the only thing swapped: the database, the policies, the
 * session and the multipart parsing are all real. What the S3 driver adds on
 * top — that the SDK talks to R2 or S3Mock — is checked by the e2e run, which
 * goes through S3Mock.
 */

let app: INestApplication;
let fixture: LearningFixture;
let store: MemoryObjectStore;
let admin: string;
let learner: string;
let otherLearner: string;
let instructor: string;
let assignmentId: string;

const PDF = Buffer.from("%PDF-1.7\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n");
const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(64, 1),
]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>');
/** An MP4's opening box, which is all the sniff reads. */
const MP4 = Buffer.concat([
  Buffer.from([0x00, 0x00, 0x00, 0x18]),
  Buffer.from("ftypisom"),
  Buffer.alloc(64, 0),
]);
/** WebM opens with Matroska's EBML header. */
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(64, 0)]);
const VTT = Buffer.from("WEBVTT\n\n00:00.000 --> 00:02.000\nHello.\n");

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    get: (url: string) =>
      agent.get(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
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

/** The body as bytes, whatever its type; superagent only buffers types it knows. */
function bytes(response: Response, done: (error: Error | null, body: Buffer) => void) {
  // In Node, superagent hands a parser the response stream itself.
  const stream = response as unknown as NodeJS.ReadableStream;
  const chunks: Buffer[] = [];
  stream.on("data", (chunk: Buffer) => chunks.push(chunk));
  stream.on("end", () => {
    done(null, Buffer.concat(chunks));
  });
}

function upload(cookie: string, query: string, name: string, bytes: Buffer) {
  return api()
    .post(`/api/v1/files?${query}`)
    .set("Cookie", cookie)
    .attach("file", bytes, name);
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  store = app.get(OBJECT_STORE);

  admin = await signIn(fixture.adminEmail);
  learner = await signIn(fixture.learnerEmail);
  otherLearner = await signIn(fixture.otherLearnerEmail);
  instructor = await signIn(fixture.instructorEmail);

  const section = await fixture.owner.section.findFirstOrThrow({
    where: { courseId: fixture.courseId },
    select: { id: true },
  });
  await api()
    .post("/api/v1/units")
    .set("Cookie", admin)
    .send({ sectionId: section.id, title: "Hand it in", type: "ASSIGNMENT" })
    .expect(201);
  assignmentId = (
    await fixture.owner.assignment.findFirstOrThrow({
      where: { tenantId: fixture.tenantId },
      select: { id: true },
    })
  ).id;

  // Work is handed in by people on the course. DECISIONS 319.
  for (const cookie of [learner, otherLearner]) {
    await api()
      .post(`/api/v1/enrollments/self/${fixture.courseId}`)
      .set("Cookie", cookie)
      .expect(200);
  }
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(() => {
  expect(store).toBeInstanceOf(MemoryObjectStore);
});

describe("uploading", () => {
  it("keeps a file, typed by its bytes rather than by the browser", async () => {
    const response = await api()
      .post("/api/v1/files?purpose=LESSON_PDF")
      .set("Cookie", instructor)
      // The browser's guess, which is ignored.
      .attach("file", PDF, { filename: "Handbook.pdf", contentType: "text/html" })
      .expect(201);

    const file = StoredFileSchema.parse(response.body);
    expect(file.url).toBe(`/api/v1/files/${file.id}`);
    expect(file.contentType).toBe("application/pdf");
    expect(file.sizeBytes).toBe(PDF.length);
    expect(file.fileName).toBe("Handbook.pdf");

    const row = await fixture.owner.storedFile.findUniqueOrThrow({
      where: { id: file.id },
    });
    expect(row.key).toBe(`${fixture.tenantId}/LESSON_PDF/${file.id}`);
    expect(store.objects.get(row.key)?.bytes.equals(PDF)).toBe(true);
  });

  it("refuses a file whose bytes are not what its name says", async () => {
    const response = await upload(
      instructor,
      "purpose=LESSON_PDF",
      "setup.pdf",
      Buffer.from("MZ\x90\x00 an executable"),
    ).expect(422);

    expect(response.body.message).toContain("is named .pdf but is not one");
  });

  it("refuses a type the purpose does not take", async () => {
    const response = await upload(admin, "purpose=LOGO", "logo.pdf", PDF).expect(422);
    expect(response.body.message).toBe("This takes PNG, JPG, JPEG, WEBP or SVG files.");
  });

  it("refuses a file over the limit, and keeps nothing of it", async () => {
    const before = store.objects.size;
    const tooBig = Buffer.concat([PNG, Buffer.alloc(1024 * 1024)]);

    const response = await upload(admin, "purpose=LOGO", "huge.png", tooBig).expect(422);

    expect(response.body.message).toContain("over 1MB");
    expect(store.objects.size).toBe(before);
    expect(
      await fixture.owner.storedFile.count({
        where: { tenantId: fixture.tenantId, fileName: "huge.png" },
      }),
    ).toBe(0);
  });

  it("is for people allowed to use the file: a learner cannot upload a logo", async () => {
    await upload(learner, "purpose=LOGO", "logo.png", PNG).expect(403);
    await upload(learner, "purpose=LESSON_PDF", "notes.pdf", PDF).expect(403);
  });

  it("takes a submission only within its assignment's rules", async () => {
    await upload(learner, "purpose=SUBMISSION", "essay.pdf", PDF).expect(422);
    await upload(
      learner,
      `purpose=SUBMISSION&assignmentId=${assignmentId}`,
      "essay.pdf",
      PDF,
    ).expect(201);

    // The new-assignment default takes PDF, Word and text — not pictures.
    const refused = await upload(
      learner,
      `purpose=SUBMISSION&assignmentId=${assignmentId}`,
      "photo.png",
      PNG,
    ).expect(422);
    expect(refused.body.message).toBe("This takes PDF, DOCX or TXT files.");
  });

  it("needs a signed-in person", async () => {
    await api()
      .post("/api/v1/files?purpose=LOGO")
      .attach("file", PNG, "logo.png")
      .expect(401);
  });
});

describe("downloading", () => {
  it("serves a logo to anybody, because the sign-in page draws it", async () => {
    const file = StoredFileSchema.parse(
      (await upload(admin, "purpose=LOGO", "logo.svg", SVG).expect(201)).body,
    );

    const response = await api().get(file.url).expect(200);

    expect(response.headers["content-type"]).toBe("image/svg+xml");
    expect(response.headers["cache-control"]).toContain("public");
    // An SVG opened on its own downloads, and could not run script if it didn't.
    expect(response.headers["content-disposition"]).toMatch(/^attachment;/);
    expect(response.headers["content-security-policy"]).toContain("sandbox");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
  });

  it("serves a lesson file to anybody signed in, and nobody else", async () => {
    const file = StoredFileSchema.parse(
      (await upload(instructor, "purpose=LESSON_PDF", "guide.pdf", PDF).expect(201)).body,
    );

    await api().get(file.url).expect(404);
    const response = await api()
      .get(file.url)
      .set("Cookie", learner)
      .buffer(true)
      .parse(bytes)
      .expect(200);

    expect(Buffer.from(response.body as Buffer).equals(PDF)).toBe(true);
    expect(response.headers["content-disposition"]).toMatch(/^inline;/);
  });

  it("serves part of a file when asked, which is how audio seeks", async () => {
    const file = StoredFileSchema.parse(
      (await upload(instructor, "purpose=LESSON_PDF", "guide.pdf", PDF).expect(201)).body,
    );

    const part = await api()
      .get(file.url)
      .set("Cookie", learner)
      .set("Range", "bytes=1-4")
      .buffer(true)
      .parse(bytes)
      .expect(206);
    expect(part.headers["content-range"]).toBe(`bytes 1-4/${String(PDF.length)}`);
    expect(Buffer.from(part.body as Buffer).toString()).toBe("PDF-");

    await api()
      .get(file.url)
      .set("Cookie", learner)
      .set("Range", `bytes=${String(PDF.length)}-`)
      .expect(416);
  });

  it("keeps a submission between its author and the people who mark", async () => {
    const file = StoredFileSchema.parse(
      (
        await upload(
          learner,
          `purpose=SUBMISSION&assignmentId=${assignmentId}`,
          "mine.pdf",
          PDF,
        ).expect(201)
      ).body,
    );

    await api().get(file.url).set("Cookie", learner).expect(200);
    await api().get(file.url).set("Cookie", admin).expect(200);
    // Another learner gets the same answer as for a file that does not exist.
    await api().get(file.url).set("Cookie", otherLearner).expect(404);
  });

  it("answers a conditional request without sending the file again", async () => {
    const file = StoredFileSchema.parse(
      (await upload(admin, "purpose=LOGO", "logo.png", PNG).expect(201)).body,
    );
    const first = await api().get(file.url).expect(200);
    await api().get(file.url).set("If-None-Match", first.headers.etag!).expect(304);
  });
});

/** QA finding #7: the lesson editor names an uploaded file instead of its address. */
describe("a file's details", () => {
  it("gives a lesson file's name, type and size to anybody signed in", async () => {
    const file = StoredFileSchema.parse(
      (await upload(instructor, "purpose=LESSON_PDF", "Fire plan.pdf", PDF).expect(201))
        .body,
    );

    const details = await api()
      .get(`/api/v1/files/${file.id}/details`)
      .set("Cookie", admin)
      .expect(200);
    expect(StoredFileSchema.parse(details.body)).toEqual(file);

    await api().get(`/api/v1/files/${file.id}/details`).expect(401);
  });

  it("keeps a submission's details to the people who may read it", async () => {
    const file = StoredFileSchema.parse(
      (
        await upload(
          learner,
          `purpose=SUBMISSION&assignmentId=${assignmentId}`,
          "mine.pdf",
          PDF,
        ).expect(201)
      ).body,
    );

    await api().get(`/api/v1/files/${file.id}/details`).set("Cookie", admin).expect(200);
    await api()
      .get(`/api/v1/files/${file.id}/details`)
      .set("Cookie", otherLearner)
      .expect(404);
    await api()
      .get(`/api/v1/files/${randomUUID()}/details`)
      .set("Cookie", admin)
      .expect(404);
  });
});

describe("using an uploaded file", () => {
  it("hands work in with the files attached", async () => {
    await fixture.owner.submission.deleteMany({ where: { assignmentId } });
    const file = StoredFileSchema.parse(
      (
        await upload(
          learner,
          `purpose=SUBMISSION&assignmentId=${assignmentId}`,
          "report.pdf",
          PDF,
        ).expect(201)
      ).body,
    );

    const response = await api()
      .post("/api/v1/assignments/submit")
      .set("Cookie", learner)
      .send({ assignmentId, text: "", fileIds: [file.id] })
      .expect(200);

    const submission = SubmissionSchema.parse(response.body);
    expect(submission.files).toEqual([
      {
        id: expect.any(String),
        fileName: "report.pdf",
        sizeBytes: PDF.length,
        url: file.url,
      },
    ]);
  });

  it("will not hand in somebody else's upload", async () => {
    const theirs = StoredFileSchema.parse(
      (
        await upload(
          otherLearner,
          `purpose=SUBMISSION&assignmentId=${assignmentId}`,
          "theirs.pdf",
          PDF,
        ).expect(201)
      ).body,
    );

    await api()
      .post("/api/v1/assignments/submit")
      .set("Cookie", learner)
      .send({ assignmentId, text: "", fileIds: [theirs.id] })
      .expect(422);
  });

  it("saves an uploaded logo, and refuses a lesson's file as one", async () => {
    const logo = StoredFileSchema.parse(
      (await upload(admin, "purpose=LOGO", "logo.png", PNG).expect(201)).body,
    );
    const pdf = StoredFileSchema.parse(
      (await upload(instructor, "purpose=LESSON_PDF", "guide.pdf", PDF).expect(201)).body,
    );

    await api()
      .patch("/api/v1/settings")
      .set("Cookie", admin)
      .send({ logoUrl: logo.url })
      .expect(200);
    // Readable without signing in as a logo, so it must have been uploaded as one.
    await api()
      .patch("/api/v1/settings")
      .set("Cookie", admin)
      .send({ logoUrl: pdf.url })
      .expect(422);

    await api()
      .patch("/api/v1/settings")
      .set("Cookie", admin)
      .send({ logoUrl: null })
      .expect(200);
  });

  it("saves an uploaded course cover", async () => {
    const cover = StoredFileSchema.parse(
      (await upload(admin, "purpose=COURSE_COVER", "cover.png", PNG).expect(201)).body,
    );

    const response = await api()
      .patch(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", admin)
      .send({ coverImageUrl: cover.url })
      .expect(200);

    expect(response.body.coverImageUrl).toBe(cover.url);
  });
});

describe("the daily sweep", () => {
  it("deletes uploads over a day old that nothing points at, and only those", async () => {
    const kept = StoredFileSchema.parse(
      (await upload(admin, "purpose=COURSE_COVER", "kept.png", PNG).expect(201)).body,
    );
    const dropped = StoredFileSchema.parse(
      (await upload(admin, "purpose=COURSE_COVER", "dropped.png", PNG).expect(201)).body,
    );
    const fresh = StoredFileSchema.parse(
      (await upload(admin, "purpose=COURSE_COVER", "fresh.png", PNG).expect(201)).body,
    );

    await api()
      .patch(`/api/v1/courses/id/${fixture.courseId}`)
      .set("Cookie", admin)
      .send({ coverImageUrl: kept.url })
      .expect(200);

    const yesterday = new Date(Date.now() - 2 * 86_400_000);
    await fixture.owner.storedFile.updateMany({
      where: { id: { in: [kept.id, dropped.id] } },
      data: { createdAt: yesterday },
    });

    const tenant = {
      id: fixture.tenantId,
      slug: "fixture-academy",
      name: "Fixture Academy",
    };
    await app
      .get(RequestContext)
      .run({ tenant, session: null }, () =>
        app.get(FilesService).sweepForTenant(new Date()),
      );

    const left = await fixture.owner.storedFile.findMany({
      where: { id: { in: [kept.id, dropped.id, fresh.id] } },
      select: { id: true, key: true },
    });
    expect(left.map((file) => file.id).sort()).toEqual([kept.id, fresh.id].sort());
    expect([...store.objects.keys()].some((key) => key.endsWith(dropped.id))).toBe(false);
  });
});

describe("video lessons", () => {
  async function videoUnit(): Promise<string> {
    const section = await fixture.owner.section.findFirstOrThrow({
      where: { courseId: fixture.courseId },
      select: { id: true },
    });
    const title = `A video ${String(Date.now())}`;
    await api()
      .post("/api/v1/units")
      .set("Cookie", admin)
      .send({ sectionId: section.id, title, type: "VIDEO" })
      .expect(201);
    return (
      await fixture.owner.unit.findFirstOrThrow({
        where: { title },
        select: { id: true },
      })
    ).id;
  }

  function saveVideo(unitId: string, playbackUrl: string, captionsUrl: string | null) {
    return api()
      .patch(`/api/v1/units/${unitId}`)
      .set("Cookie", admin)
      .send({
        // A video block on a page, after some text: the sweep has to find a
        // file wherever on the page it sits, not only at the top level.
        content: {
          type: "PAGE",
          blocks: [
            { id: "intro", kind: "TEXT", style: "PLAIN", html: "<p>Watch this.</p>" },
            {
              id: "film",
              kind: "VIDEO",
              playbackUrl,
              durationSeconds: 120,
              captionsUrl,
              transcript: null,
              requiredPercent: 90,
            },
          ],
        },
      });
  }

  it("takes an MP4 or WebM video and WebVTT captions, typed by their bytes", async () => {
    const mp4 = StoredFileSchema.parse(
      (await upload(admin, "purpose=LESSON_VIDEO", "Intro.mp4", MP4).expect(201)).body,
    );
    expect(mp4.contentType).toBe("video/mp4");

    const webm = StoredFileSchema.parse(
      (await upload(admin, "purpose=LESSON_VIDEO", "Intro.webm", WEBM).expect(201)).body,
    );
    expect(webm.contentType).toBe("video/webm");

    const vtt = StoredFileSchema.parse(
      (await upload(admin, "purpose=LESSON_CAPTIONS", "Intro.vtt", VTT).expect(201)).body,
    );
    expect(vtt.contentType).toBe("text/vtt; charset=utf-8");
  });

  it("refuses a document dressed as a video, and a video from a learner", async () => {
    await upload(admin, "purpose=LESSON_VIDEO", "Intro.mp4", PDF).expect(422);
    await upload(learner, "purpose=LESSON_VIDEO", "Intro.mp4", MP4).expect(403);
  });

  it("saves an uploaded video or a YouTube link, and refuses what cannot play", async () => {
    const unitId = await videoUnit();
    const video = StoredFileSchema.parse(
      (await upload(admin, "purpose=LESSON_VIDEO", "Intro.mp4", MP4).expect(201)).body,
    );
    const captions = StoredFileSchema.parse(
      (await upload(admin, "purpose=LESSON_CAPTIONS", "Intro.vtt", VTT).expect(201)).body,
    );

    await saveVideo(unitId, video.url, captions.url).expect(200);
    await saveVideo(unitId, "https://youtu.be/dQw4w9WgXcQ", null).expect(200);

    const refused = await saveVideo(
      unitId,
      "https://drive.google.com/file/d/abc/view",
      null,
    ).expect(422);
    expect(refused.body.fieldErrors["content.blocks.1.playbackUrl"]).toBeDefined();

    // A captions file is not a video, even though both are uploads.
    await saveVideo(unitId, captions.url, null).expect(422);
  });

  it("keeps an uploaded video and its captions through the daily sweep", async () => {
    const unitId = await videoUnit();
    const video = StoredFileSchema.parse(
      (await upload(admin, "purpose=LESSON_VIDEO", "Kept.mp4", MP4).expect(201)).body,
    );
    const captions = StoredFileSchema.parse(
      (await upload(admin, "purpose=LESSON_CAPTIONS", "Kept.vtt", VTT).expect(201)).body,
    );
    await saveVideo(unitId, video.url, captions.url).expect(200);

    await fixture.owner.storedFile.updateMany({
      where: { id: { in: [video.id, captions.id] } },
      data: { createdAt: new Date(Date.now() - 2 * 86_400_000) },
    });
    await app.get(RequestContext).run(
      {
        tenant: {
          id: fixture.tenantId,
          slug: "fixture-academy",
          name: "Fixture Academy",
        },
        session: null,
      },
      () => app.get(FilesService).sweepForTenant(new Date()),
    );

    const left = await fixture.owner.storedFile.findMany({
      where: { id: { in: [video.id, captions.id] } },
      select: { id: true },
    });
    expect(left).toHaveLength(2);
  });
});
