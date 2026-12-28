import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import {
  CourseDeleteCheckSchema,
  CourseDetailSchema,
  CreatedFromTemplateSchema,
  PublishCheckSchema,
  PublishResultSchema,
} from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";
import { buildLearningFixture, type LearningFixture } from "../test/learning-fixture.js";
import { MAIL_TRANSPORT, type MemoryTransport } from "../mail/transport.js";
import { DeliveryService } from "../notify/delivery.service.js";
import { RequestContext } from "../tenancy/request-context.js";

/**
 * Building a course.
 *
 * The group that earns its place is "whose course is it". A flat permission
 * list can say an instructor edits courses; only the object can say whether
 * they edit *this* one, and that distinction is the reason the rules are a
 * CASL ability rather than a lookup table.
 */

let app: INestApplication;
let fixture: LearningFixture;
let admin: string;
let cleo: string;
let dev: string;
let learner: string;

/** A lesson page of one block, as the editor sends it. */
const page = (block: Record<string, unknown>) => ({ type: "PAGE", blocks: [block] });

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
    delete: (url: string) =>
      agent.delete(url).set("X-Forwarded-For", ip).set("Host", fixture.host),
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

/** A fresh draft course owned by Cleo, for the tests that mutate one. */
async function newCourse(cookie: string, title = "A New Course"): Promise<string> {
  const response = await api()
    .post("/api/v1/courses")
    .set("Cookie", cookie)
    .send({ title, category: "Compliance", templateId: null })
    .expect(201);

  return response.body.id as string;
}

beforeAll(async () => {
  app = await createTestApp();
  fixture = await buildLearningFixture();
  admin = await signIn(fixture.adminEmail);
  cleo = await signIn(fixture.instructorEmail);
  dev = await signIn(fixture.otherInstructorEmail);
  learner = await signIn(fixture.learnerEmail);
});

afterAll(async () => {
  await fixture?.cleanUp();
  await app?.close();
});

beforeEach(async () => {
  await fixture.owner.course.deleteMany({
    where: { tenantId: fixture.tenantId, id: { not: fixture.courseId } },
  });
});

describe("creating a course", () => {
  it("starts as a draft nobody can stumble on", async () => {
    const response = await api()
      .post("/api/v1/courses")
      .set("Cookie", cleo)
      .send({ title: "Fire Drill Refresher", category: "Compliance", templateId: null })
      .expect(201);

    const course = CourseDetailSchema.parse(response.body);

    expect(course.status).toBe("DRAFT");
    // Assigned-only as well as draft: a half-written course belongs to
    // whoever was sent it, not to the catalogue.
    expect(course.visibility).toBe("ASSIGNED_ONLY");
    expect(course.unitCount).toBe(0);
  });

  it("takes a long title whose address is cut at a hyphen", async () => {
    // Sixty characters into this title's slug there is a hyphen. Cut there and
    // left alone, the slug ended in one, and the course was refused on its way
    // back out: a 500, for a title with nothing wrong with it.
    const title = "MAINTENANCE PRO_How to Upload Invoices and Track Work Order Status";

    const response = await api()
      .post("/api/v1/courses")
      .set("Cookie", cleo)
      .send({ title, category: "Compliance", templateId: null })
      .expect(201);

    const course = CourseDetailSchema.parse(response.body);

    expect(course.title).toBe(title);
    expect(course.slug).toMatch(
      /^maintenance-pro-how-to-upload-invoices-and-track-work-order(-\d+)?$/,
    );
  });

  it("makes its author one of its instructors", async () => {
    // Without this an instructor creates a course and immediately cannot edit
    // it, because the ownership rule finds them absent from their own course.
    const id = await newCourse(cleo);

    const course = await fixture.owner.course.findUniqueOrThrow({
      where: { id },
      select: { instructors: { select: { user: { select: { email: true } } } } },
    });

    expect(course.instructors.map((i) => i.user.email)).toContain(
      fixture.instructorEmail,
    );
  });

  it("gives it a slug derived from the title", async () => {
    const response = await api()
      .post("/api/v1/courses")
      .set("Cookie", cleo)
      .send({
        title: "Manual Handling: The Basics",
        category: "Safety",
        templateId: null,
      })
      .expect(201);

    expect(response.body.slug).toBe("manual-handling-the-basics");
  });

  it("does not collide when two courses share a title", async () => {
    await newCourse(cleo, "Same Name");

    const second = await api()
      .post("/api/v1/courses")
      .set("Cookie", cleo)
      .send({ title: "Same Name", category: "Compliance", templateId: null })
      .expect(201);

    expect(second.body.slug).toBe("same-name-2");
  });

  it("is refused to a learner", async () => {
    await api()
      .post("/api/v1/courses")
      .set("Cookie", learner)
      .send({ title: "Nope", category: "Compliance", templateId: null })
      .expect(403);
  });
});

describe("whose course is it", () => {
  it("lets the instructor who teaches it edit it", async () => {
    const id = await newCourse(cleo);

    await api()
      .patch(`/api/v1/courses/id/${id}`)
      .set("Cookie", cleo)
      .send({ summary: "Written by the person who teaches it." })
      .expect(200);
  });

  it("refuses an instructor who does not", async () => {
    /*
     * Dev holds `course:edit` — the flat list says so, and the UI will draw
     * them an Edit button. This is the check the flat list cannot make.
     */
    const id = await newCourse(cleo);

    await api()
      .patch(`/api/v1/courses/id/${id}`)
      .set("Cookie", dev)
      .send({ summary: "Not mine to write." })
      .expect(403);
  });

  it("lets an administrator edit anybody's", async () => {
    const id = await newCourse(cleo);

    await api()
      .patch(`/api/v1/courses/id/${id}`)
      .set("Cookie", admin)
      .send({ summary: "Admins are not limited to their own." })
      .expect(200);
  });

  it("applies to the outline as well as the course", async () => {
    // The check belongs on every mutation, not only the obvious one.
    const id = await newCourse(cleo);

    await api()
      .post("/api/v1/sections")
      .set("Cookie", dev)
      .send({ courseId: id, title: "Sneaking a section in" })
      .expect(403);
  });
});

describe("the outline", () => {
  let courseId: string;
  let sectionId: string;

  beforeEach(async () => {
    courseId = await newCourse(cleo);

    const response = await api()
      .post("/api/v1/sections")
      .set("Cookie", cleo)
      .send({ courseId, title: "First section" })
      .expect(201);

    sectionId = response.body.sections[0].id as string;
  });

  it("returns the whole course after every change", async () => {
    // The builder's state is the outline, so a mutation that returned only
    // the thing it touched would leave the screen holding a stale view.
    const response = await api()
      .patch(`/api/v1/sections/${sectionId}`)
      .set("Cookie", cleo)
      .send({ title: "Renamed" })
      .expect(200);

    const course = CourseDetailSchema.parse(response.body);
    expect(course.sections[0]?.title).toBe("Renamed");
  });

  it("seeds a new unit with content, because the union has no empty case", async () => {
    const response = await api()
      .post("/api/v1/units")
      .set("Cookie", cleo)
      .send({ sectionId, title: "A lesson", type: "VIDEO" })
      .expect(201);

    const unit = CourseDetailSchema.parse(response.body).sections[0]?.units[0];

    // A page that starts with a video block, which has to be watched — the
    // rule a video lesson had, on the block now (decision 213).
    expect(unit?.type).toBe("VIDEO");
    expect(unit?.content.type).toBe("PAGE");
    const block = unit?.content.type === "PAGE" ? unit.content.blocks[0] : undefined;
    expect(block?.kind).toBe("VIDEO");
    expect(block?.kind === "VIDEO" ? block.requiredPercent : null).toBe(90);
    expect(unit?.completionCriteria.kind).toBe("REACHED_END");
  });

  it("reads a page's type off the block it leads with", async () => {
    const created = await api()
      .post("/api/v1/units")
      .set("Cookie", cleo)
      .send({ sectionId, title: "A reading", type: "TEXT" })
      .expect(201);
    const unitId = created.body.sections[0].units[0].id as string;

    const response = await api()
      .patch(`/api/v1/units/${unitId}`)
      .set("Cookie", cleo)
      .send({
        content: {
          type: "PAGE",
          blocks: [
            {
              id: "intro",
              kind: "TEXT",
              style: "PLAIN",
              html: "<p>Before the video.</p>",
            },
            {
              id: "film",
              kind: "VIDEO",
              playbackUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
              durationSeconds: 212,
              captionsUrl: null,
              transcript: null,
              requiredPercent: null,
            },
          ],
        },
      })
      .expect(200);

    const unit = CourseDetailSchema.parse(response.body).sections[0]?.units[0];
    expect(unit?.type, "a reading with a video in it reads as a video").toBe("VIDEO");
  });

  it("creates the quiz a quiz unit points at", async () => {
    const response = await api()
      .post("/api/v1/units")
      .set("Cookie", cleo)
      .send({ sectionId, title: "A quiz", type: "QUIZ" })
      .expect(201);

    const unit = CourseDetailSchema.parse(response.body).sections[0]?.units[0];
    expect(unit?.content.type).toBe("QUIZ");

    const quizId = unit?.content.type === "QUIZ" ? unit.content.quizId : null;
    const quiz = await fixture.owner.quiz.findUnique({ where: { id: quizId ?? "" } });

    // The unit's content is not a dangling reference — the row is there.
    expect(quiz).not.toBeNull();
    // Titled as its lesson is, not "New quiz". DECISIONS 237.
    expect(quiz?.title).toBe("A quiz");
  });

  it("keeps the course's totals in step with the outline", async () => {
    for (const type of ["TEXT", "VIDEO", "QUIZ"]) {
      await api()
        .post("/api/v1/units")
        .set("Cookie", cleo)
        .send({ sectionId, title: `A ${type}`, type })
        .expect(201);
    }

    const course = await fixture.owner.course.findUniqueOrThrow({
      where: { id: courseId },
      select: { unitCount: true, estimatedMinutes: true },
    });

    // 3 + 5 + 5, from the placeholders.
    expect(course.unitCount).toBe(3);
    expect(course.estimatedMinutes).toBe(13);
  });

  it("refuses to change a unit's content to a different kind", async () => {
    // A page cannot become a quiz: a quiz points at a row of its own, which
    // a page has not got.
    const created = await api()
      .post("/api/v1/units")
      .set("Cookie", cleo)
      .send({ sectionId, title: "A video", type: "VIDEO" })
      .expect(201);

    const unitId = created.body.sections[0].units[0].id as string;

    const response = await api()
      .patch(`/api/v1/units/${unitId}`)
      .set("Cookie", cleo)
      .send({ content: { type: "QUIZ", quizId: "not-this-lessons" } })
      .expect(409);

    expect(response.body.code).toBe("CONFLICT");
  });

  it("renumbers from zero after a deletion", async () => {
    const ids: string[] = [];

    for (const title of ["One", "Two", "Three"]) {
      const created = await api()
        .post("/api/v1/units")
        .set("Cookie", cleo)
        .send({ sectionId, title, type: "TEXT" })
        .expect(201);
      ids.push(created.body.sections[0].units.at(-1).id as string);
    }

    await api().delete(`/api/v1/units/${ids[1]!}`).set("Cookie", cleo).expect(200);

    const units = await fixture.owner.unit.findMany({
      where: { sectionId },
      orderBy: { order: "asc" },
      select: { title: true, order: true },
    });

    // Gaps matter: `@@unique([sectionId, order])` means a later reorder that
    // wrote 0,1 over 0,2 would collide.
    expect(units.map((u) => u.order)).toEqual([0, 1]);
    expect(units.map((u) => u.title)).toEqual(["One", "Three"]);
  });

  it("reorders units, including swapping two", async () => {
    const ids: string[] = [];

    for (const title of ["One", "Two"]) {
      const created = await api()
        .post("/api/v1/units")
        .set("Cookie", cleo)
        .send({ sectionId, title, type: "TEXT" })
        .expect(201);
      ids.push(created.body.sections[0].units.at(-1).id as string);
    }

    /*
     * A straight swap is the case that breaks a naive implementation: writing
     * the new numbers directly lands the first update on a position the
     * second still holds, and the unique constraint rejects it.
     */
    const response = await api()
      .post("/api/v1/units/reorder")
      .set("Cookie", cleo)
      .send({ sectionId, unitIds: [ids[1]!, ids[0]!] })
      .expect(200);

    const titles = CourseDetailSchema.parse(response.body).sections[0]?.units.map(
      (unit) => unit.title,
    );

    expect(titles).toEqual(["Two", "One"]);
  });

  it("moves a unit between sections", async () => {
    const created = await api()
      .post("/api/v1/units")
      .set("Cookie", cleo)
      .send({ sectionId, title: "Travelling lesson", type: "TEXT" })
      .expect(201);

    const unitId = created.body.sections[0].units[0].id as string;

    const withSecond = await api()
      .post("/api/v1/sections")
      .set("Cookie", cleo)
      .send({ courseId, title: "Second section" })
      .expect(201);

    const secondId = withSecond.body.sections[1].id as string;

    const response = await api()
      .post("/api/v1/units/reorder")
      .set("Cookie", cleo)
      .send({ sectionId: secondId, unitIds: [unitId] })
      .expect(200);

    const course = CourseDetailSchema.parse(response.body);

    expect(course.sections[0]?.units).toHaveLength(0);
    expect(course.sections[1]?.units[0]?.title).toBe("Travelling lesson");
  });

  it("refuses a reorder that does not name every section", async () => {
    await api()
      .post("/api/v1/sections")
      .set("Cookie", cleo)
      .send({ courseId, title: "Second section" })
      .expect(201);

    // A partial list would leave the section it missed at its old position,
    // colliding with the new numbers.
    const response = await api()
      .post("/api/v1/sections/reorder")
      .set("Cookie", cleo)
      .send({ courseId, sectionIds: [sectionId] })
      .expect(422);

    expect(response.body.code).toBe("NOT_ALLOWED");
  });
});

/** Planning the outline in one list. DECISIONS 276. */
describe("planning the outline", () => {
  let courseId: string;

  beforeEach(async () => {
    courseId = await newCourse(cleo);
  });

  const plan = (cookie: string, modules: unknown[]) =>
    api()
      .post("/api/v1/sections/outline")
      .set("Cookie", cookie)
      .send({ courseId, modules });

  it("builds every module and lesson in one call, each kind as it starts", async () => {
    const response = await plan(cleo, [
      {
        id: null,
        title: "Getting started",
        lessons: [
          { id: null, title: "Welcome", type: "TEXT" },
          { id: null, title: "Check yourself", type: "QUIZ" },
        ],
      },
      {
        id: null,
        title: "Doing the work",
        lessons: [
          { id: null, title: "Hand in a plan", type: "ASSIGNMENT" },
          { id: null, title: "How did it go?", type: "SURVEY" },
        ],
      },
    ]).expect(200);

    const course = CourseDetailSchema.parse(response.body);
    expect(course.sections.map((section) => section.title)).toEqual([
      "Getting started",
      "Doing the work",
    ]);
    expect(
      course.sections.flatMap((section) =>
        section.units.map((unit) => [unit.title, unit.type, unit.order]),
      ),
    ).toEqual([
      ["Welcome", "TEXT", 0],
      ["Check yourself", "QUIZ", 1],
      ["Hand in a plan", "ASSIGNMENT", 0],
      ["How did it go?", "SURVEY", 1],
    ]);
    expect(course.unitCount).toBe(4);

    // The quiz and the assignment are named as their lessons are.
    const quizUnit = course.sections[0]?.units[1];
    const quiz = await fixture.owner.quiz.findFirst({ where: { unitId: quizUnit?.id } });
    expect(quiz?.title).toBe("Check yourself");

    // The new lesson, quiz and assignment are empty, so it cannot be published
    // yet. A survey starts with a question, so it is not.
    const check = PublishCheckSchema.parse(
      (
        await api()
          .get(`/api/v1/courses/id/${courseId}/publish-check`)
          .set("Cookie", cleo)
          .expect(200)
      ).body,
    );
    const empty = new Set(
      check.issues
        .filter((issue) => issue.code === "EMPTY_UNIT")
        .map((issue) => issue.unitId),
    );
    expect(
      course.sections
        .flatMap((section) => section.units)
        .filter((unit) => empty.has(unit.id))
        .map((unit) => unit.title),
    ).toEqual(["Welcome", "Check yourself", "Hand in a plan"]);
    expect(check.canPublish).toBe(false);

    // The unfinished lesson's issue names its block, so the checklist opens
    // the lesson there. DECISIONS 289.
    const welcome = course.sections[0]?.units[0];
    const welcomeBlock =
      welcome?.content.type === "PAGE" ? welcome.content.blocks[0]?.id : undefined;
    expect(welcomeBlock).toBeDefined();
    expect(
      check.issues.find(
        (issue) => issue.code === "EMPTY_UNIT" && issue.unitId === welcome?.id,
      )?.blockId,
    ).toBe(welcomeBlock);
  });

  it("renames, moves and removes what the course already has", async () => {
    const first = CourseDetailSchema.parse(
      (
        await plan(cleo, [
          {
            id: null,
            title: "One",
            lessons: [
              { id: null, title: "A", type: "TEXT" },
              { id: null, title: "B", type: "TEXT" },
            ],
          },
          { id: null, title: "Two", lessons: [{ id: null, title: "C", type: "QUIZ" }] },
        ]).expect(200)
      ).body,
    );
    const [one, two] = first.sections;
    const [a, b] = one?.units ?? [];
    const c = two?.units[0];

    // Two goes first and takes A; B is left out; C is renamed; D is new.
    const response = await plan(cleo, [
      {
        id: two?.id,
        title: "Two, first now",
        lessons: [
          { id: a?.id, title: "A", type: "TEXT" },
          { id: c?.id, title: "C, renamed", type: "QUIZ" },
        ],
      },
      { id: one?.id, title: "One", lessons: [{ id: null, title: "D", type: "TEXT" }] },
    ]).expect(200);

    const course = CourseDetailSchema.parse(response.body);
    expect(course.sections.map((section) => [section.id, section.title])).toEqual([
      [two?.id, "Two, first now"],
      [one?.id, "One"],
    ]);
    expect(course.sections[0]?.units.map((unit) => [unit.id, unit.title])).toEqual([
      [a?.id, "A"],
      [c?.id, "C, renamed"],
    ]);
    expect(course.sections[1]?.units.map((unit) => unit.title)).toEqual(["D"]);
    expect(await fixture.owner.unit.count({ where: { id: b?.id } })).toBe(0);

    const quiz = await fixture.owner.quiz.findFirst({ where: { unitId: c?.id } });
    expect(quiz?.title).toBe("C, renamed");
  });

  it("removes a module left out, and its lessons with it", async () => {
    const first = CourseDetailSchema.parse(
      (
        await plan(cleo, [
          {
            id: null,
            title: "Keep",
            lessons: [{ id: null, title: "Kept", type: "TEXT" }],
          },
          {
            id: null,
            title: "Drop",
            lessons: [{ id: null, title: "Gone", type: "TEXT" }],
          },
        ]).expect(200)
      ).body,
    );
    const keep = first.sections[0];

    const course = CourseDetailSchema.parse(
      (
        await plan(cleo, [
          {
            id: keep?.id,
            title: "Keep",
            lessons: keep?.units.map((unit) => ({
              id: unit.id,
              title: unit.title,
              type: "TEXT",
            })),
          },
        ]).expect(200)
      ).body,
    );

    expect(course.sections.map((section) => section.title)).toEqual(["Keep"]);
    expect(course.unitCount).toBe(1);
  });

  it("refuses a lesson from another course", async () => {
    const otherUnit = await fixture.owner.unit.findFirstOrThrow({
      where: { section: { courseId: fixture.courseId } },
      select: { id: true },
    });

    await plan(cleo, [
      {
        id: null,
        title: "Mine",
        lessons: [{ id: otherUnit.id, title: "Theirs", type: "TEXT" }],
      },
    ]).expect(404);

    // Nothing was made on the way to finding out.
    expect(await fixture.owner.section.count({ where: { courseId } })).toBe(0);
  });

  it("refuses a list that names a lesson twice", async () => {
    const first = CourseDetailSchema.parse(
      (
        await plan(cleo, [
          { id: null, title: "One", lessons: [{ id: null, title: "A", type: "TEXT" }] },
        ]).expect(200)
      ).body,
    );
    const a = first.sections[0]?.units[0];

    const response = await plan(cleo, [
      {
        id: first.sections[0]?.id,
        title: "One",
        lessons: [
          { id: a?.id, title: "A", type: "TEXT" },
          { id: a?.id, title: "A again", type: "TEXT" },
        ],
      },
    ]).expect(422);
    expect(response.body.code).toBe("NOT_ALLOWED");
  });

  it("is only for someone who can edit the course", async () => {
    await plan(dev, [{ id: null, title: "Sneaking in", lessons: [] }]).expect(403);
    await plan(learner, [{ id: null, title: "Sneaking in", lessons: [] }]).expect(403);
  });
});

/**
 * What an author can store.
 *
 * Every request here is one the builder would never send: its editor cannot
 * produce an event handler or a `javascript:` address. That is the point. The
 * person sending them is an instructor with a session and a terminal, and what
 * they store is rendered as HTML for every learner and administrator who opens
 * the course — the admin included, whose session is the prize.
 */
describe("what an author can store", () => {
  let courseId: string;
  let sectionId: string;

  beforeEach(async () => {
    courseId = await newCourse(cleo);

    const response = await api()
      .post("/api/v1/sections")
      .set("Cookie", cleo)
      .send({ courseId, title: "First section" })
      .expect(201);

    sectionId = response.body.sections[0].id as string;
  });

  async function newTextUnit(): Promise<string> {
    const created = await api()
      .post("/api/v1/units")
      .set("Cookie", cleo)
      .send({ sectionId, title: "A lesson", type: "TEXT" })
      .expect(201);

    return created.body.sections[0].units[0].id as string;
  }

  it("cleans lesson text before it is stored, not only before it is shown", async () => {
    const unitId = await newTextUnit();

    const response = await api()
      .patch(`/api/v1/units/${unitId}`)
      .set("Cookie", cleo)
      .send({
        content: page({
          id: "t",
          kind: "TEXT",
          style: "PLAIN",
          html: "<p>Read this.</p><img src=x onerror=\"fetch('/api/v1/users')\">",
        }),
      })
      .expect(200);

    const cleaned = page({
      id: "t",
      kind: "TEXT",
      style: "PLAIN",
      html: "<p>Read this.</p>",
    });
    const unit = CourseDetailSchema.parse(response.body).sections[0]?.units[0];
    expect(unit?.content).toEqual(cleaned);

    // The row itself, because a cleaner that only ran on the way out would
    // leave the payload waiting for the first reader that forgot to call it.
    const row = await fixture.owner.unit.findUniqueOrThrow({
      where: { id: unitId },
      select: { content: true },
    });
    expect(row.content).toEqual(cleaned);
  });

  it("cleans the text inside tabs and a process too", async () => {
    const unitId = await newTextUnit();
    const attack = '<p>Fine.</p><img src=x onerror="alert(1)">';

    const response = await api()
      .patch(`/api/v1/units/${unitId}`)
      .set("Cookie", cleo)
      .send({
        content: {
          type: "PAGE",
          blocks: [
            {
              id: "tabs",
              kind: "TABS",
              layout: "TABS",
              items: [{ id: "one", title: "One", html: attack, image: null }],
            },
            {
              id: "steps",
              kind: "PROCESS",
              intro: { title: "How", html: attack },
              steps: [{ id: "s1", title: "First", html: attack, image: null }],
            },
          ],
        },
      })
      .expect(200);

    const unit = CourseDetailSchema.parse(response.body).sections[0]?.units[0];
    const blocks = unit?.content.type === "PAGE" ? unit.content.blocks : [];
    const tabs = blocks.find((block) => block.kind === "TABS");
    const steps = blocks.find((block) => block.kind === "PROCESS");
    expect(tabs?.kind === "TABS" ? tabs.items[0]?.html : null).toBe("<p>Fine.</p>");
    expect(steps?.kind === "PROCESS" ? steps.intro.html : null).toBe("<p>Fine.</p>");
    expect(steps?.kind === "PROCESS" ? steps.steps[0]?.html : null).toBe("<p>Fine.</p>");
  });

  it("cleans a course description the same way", async () => {
    const response = await api()
      .patch(`/api/v1/courses/id/${courseId}`)
      .set("Cookie", cleo)
      .send({
        description: '<p onmouseover="alert(1)">Welcome.</p><script>alert(2)</script>',
      })
      .expect(200);

    expect(CourseDetailSchema.parse(response.body).description).toBe("<p>Welcome.</p>");
  });

  it("refuses a lesson that was nothing but an attack, on the field", async () => {
    const unitId = await newTextUnit();

    const response = await api()
      .patch(`/api/v1/units/${unitId}`)
      .set("Cookie", cleo)
      .send({
        content: page({
          id: "t",
          kind: "TEXT",
          style: "PLAIN",
          html: "<script>alert(1)</script>",
        }),
      })
      .expect(422);

    expect(response.body.code).toBe("VALIDATION_FAILED");
    expect(response.body.fieldErrors).toHaveProperty(["content.blocks.0.html"]);
  });

  it("refuses an address that is not a web address", async () => {
    // The embed is rendered in an iframe and the video in a player; neither
    // has any business being handed a `javascript:` or `data:` URL.
    const created = await api()
      .post("/api/v1/units")
      .set("Cookie", cleo)
      .send({ sectionId, title: "An embed", type: "EMBED" })
      .expect(201);
    const unitId = created.body.sections[0].units[0].id as string;

    for (const embedUrl of [
      "javascript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
    ]) {
      const response = await api()
        .patch(`/api/v1/units/${unitId}`)
        .set("Cookie", cleo)
        .send({
          content: page({ id: "e", kind: "EMBED", embedUrl, aspectRatio: "16/9" }),
        })
        .expect(422);

      expect(Object.keys(response.body.fieldErrors ?? {}).join(), embedUrl).toMatch(
        /content\.blocks\.0\.embedUrl/,
      );
    }
  });
});

describe("publishing", () => {
  let courseId: string;
  let sectionId: string;

  beforeEach(async () => {
    courseId = await newCourse(cleo);
    const response = await api()
      .post("/api/v1/sections")
      .set("Cookie", cleo)
      .send({ courseId, title: "First section" })
      .expect(201);
    sectionId = response.body.sections[0].id as string;
  });

  it("refuses an empty course, and says why", async () => {
    const check = await api()
      .get(`/api/v1/courses/id/${courseId}/publish-check`)
      .set("Cookie", cleo)
      .expect(200);

    const result = PublishCheckSchema.parse(check.body);
    const codes = result.issues.map((issue) => issue.code);

    expect(result.canPublish).toBe(false);
    // The summary is still the placeholder, and the section is empty.
    expect(codes).toContain("NO_SUMMARY");
    expect(codes).toContain("EMPTY_SECTION");
  });

  it("treats a missing cover image as a nag rather than a blocker", async () => {
    const check = await api()
      .get(`/api/v1/courses/id/${courseId}/publish-check`)
      .set("Cookie", cleo)
      .expect(200);

    const cover = PublishCheckSchema.parse(check.body).issues.find(
      (issue) => issue.code === "NO_COVER_IMAGE",
    );

    expect(cover?.blocking).toBe(false);
  });

  it("refuses the publish itself, not only the button", async () => {
    // The check is a separate request, so anything could have changed between
    // the two — "the button was enabled" is not a guarantee.
    const response = await api()
      .post(`/api/v1/courses/id/${courseId}/publish`)
      .set("Cookie", admin)
      .expect(422);

    expect(response.body.message).toContain("checklist");
  });

  it("publishes once the blocking issues are gone", async () => {
    await api()
      .patch(`/api/v1/courses/id/${courseId}`)
      .set("Cookie", cleo)
      .send({ summary: "A real summary, written by a person." })
      .expect(200);

    await api()
      .post("/api/v1/units")
      .set("Cookie", cleo)
      .send({ sectionId, title: "A lesson", type: "TEXT" })
      .expect(201);

    const unitId = (
      await fixture.owner.unit.findFirstOrThrow({
        where: { sectionId },
        select: { id: true },
      })
    ).id;

    await api()
      .patch(`/api/v1/units/${unitId}`)
      .set("Cookie", cleo)
      .send({
        content: page({
          id: "t",
          kind: "TEXT",
          style: "PLAIN",
          html: "<p>Something worth reading.</p>",
        }),
      })
      .expect(200);

    const check = await api()
      .get(`/api/v1/courses/id/${courseId}/publish-check`)
      .set("Cookie", cleo)
      .expect(200);

    expect(PublishCheckSchema.parse(check.body).canPublish).toBe(true);

    const published = await api()
      .post(`/api/v1/courses/id/${courseId}/publish`)
      .set("Cookie", admin)
      .expect(200);

    const result = PublishResultSchema.parse(published.body);
    expect(result.course.status).toBe("PUBLISHED");
    // Nobody was given it, so nobody was enrolled or emailed.
    expect(result).toMatchObject({ enrolledCount: 0, emailCount: 0 });
  });

  it("archives without touching anybody's record of having taken it", async () => {
    const before = await fixture.owner.enrollment.count({
      where: { courseId: fixture.courseId },
    });

    await api()
      .post(`/api/v1/courses/id/${fixture.courseId}/archive`)
      .set("Cookie", admin)
      .expect(200);

    const after = await fixture.owner.enrollment.count({
      where: { courseId: fixture.courseId },
    });

    expect(after).toBe(before);

    // Put it back, because the other suites expect it published.
    await fixture.owner.course.update({
      where: { id: fixture.courseId },
      data: { status: "PUBLISHED" },
    });
  });
});

describe("deleting a course", () => {
  it("deletes one nobody has been enrolled on, with everything in it", async () => {
    const id = await newCourse(admin, "A Spare Draft");
    const outline = await api()
      .post("/api/v1/sections")
      .set("Cookie", admin)
      .send({ courseId: id, title: "Part one" })
      .expect(201);
    await api()
      .post("/api/v1/units")
      .set("Cookie", admin)
      .send({ sectionId: outline.body.sections[0].id, title: "A lesson", type: "TEXT" })
      .expect(201);

    // Another course that asks for this one first, so the check has
    // something to say about what deleting undoes.
    const other = await newCourse(admin, "Comes After");
    await fixture.owner.coursePrerequisite.create({
      data: { courseId: other, prerequisiteId: id, tenantId: fixture.tenantId },
    });

    const check = await api()
      .get(`/api/v1/courses/id/${id}/delete-check`)
      .set("Cookie", admin)
      .expect(200);

    expect(CourseDeleteCheckSchema.parse(check.body)).toEqual({
      enrolments: 0,
      certificates: 0,
      paths: 0,
      groups: 0,
      dependents: 1,
      canDelete: true,
    });

    await api().delete(`/api/v1/courses/id/${id}`).set("Cookie", admin).expect(204);

    expect(await fixture.owner.course.count({ where: { id } })).toBe(0);
    expect(await fixture.owner.section.count({ where: { courseId: id } })).toBe(0);
    expect(
      await fixture.owner.coursePrerequisite.count({ where: { prerequisiteId: id } }),
    ).toBe(0);
  });

  it("refuses one somebody has been enrolled on, and leaves it as it was", async () => {
    const id = await newCourse(admin, "Taken Once");
    const learner = await fixture.owner.user.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, email: fixture.learnerEmail },
      select: { id: true },
    });
    await fixture.owner.enrollment.create({
      data: {
        tenantId: fixture.tenantId,
        userId: learner.id,
        courseId: id,
        source: "MANUAL",
        status: "IN_PROGRESS",
        progressPercent: 0,
        minutesRemaining: 0,
        unitsRemaining: 0,
      },
    });

    const check = await api()
      .get(`/api/v1/courses/id/${id}/delete-check`)
      .set("Cookie", admin)
      .expect(200);

    expect(check.body.enrolments).toBe(1);
    expect(check.body.canDelete).toBe(false);

    const response = await api()
      .delete(`/api/v1/courses/id/${id}`)
      .set("Cookie", admin)
      .expect(409);

    expect(response.body.message).toContain("Archive it instead");
    expect(await fixture.owner.course.count({ where: { id } })).toBe(1);
    expect(await fixture.owner.enrollment.count({ where: { courseId: id } })).toBe(1);
  });

  it("is for administrators, not the instructor who wrote it", async () => {
    const id = await newCourse(cleo);

    await api()
      .get(`/api/v1/courses/id/${id}/delete-check`)
      .set("Cookie", cleo)
      .expect(403);
    await api().delete(`/api/v1/courses/id/${id}`).set("Cookie", cleo).expect(403);
    expect(await fixture.owner.course.count({ where: { id } })).toBe(1);
  });
});

/* ---- phase 2: templates, chosen lessons, publish and assign (DECISIONS 302) */

/** What the queue would do: send everything waiting, in the fixture tenant. */
function sendQueued(): Promise<number> {
  return app.get(RequestContext).run(
    {
      tenant: { id: fixture.tenantId, slug: "fixture-academy", name: "Fixture Academy" },
      session: null,
    },
    () => app.get(DeliveryService).deliverQueued(),
  );
}

/** A draft with one written lesson and a summary: ready to publish. */
async function publishableDraft(
  cookie: string,
  title = "Ready To Go",
): Promise<{ courseId: string; unitIds: string[] }> {
  const courseId = await newCourse(cookie, title);
  await api()
    .patch(`/api/v1/courses/id/${courseId}`)
    .set("Cookie", cookie)
    .send({ summary: "A real summary, written by a person." })
    .expect(200);
  const withSection = await api()
    .post("/api/v1/sections")
    .set("Cookie", cookie)
    .send({ courseId, title: "Part one" })
    .expect(201);
  const sectionId = CourseDetailSchema.parse(withSection.body).sections[0]!.id;

  for (const title of ["First", "Second"]) {
    await api()
      .post("/api/v1/units")
      .set("Cookie", cookie)
      .send({ sectionId, title, type: "TEXT" })
      .expect(201);
  }
  const units = await fixture.owner.unit.findMany({
    where: { sectionId },
    orderBy: { order: "asc" },
    select: { id: true },
  });
  for (const unit of units) {
    await api()
      .patch(`/api/v1/units/${unit.id}`)
      .set("Cookie", cookie)
      .send({
        content: page({
          id: "t",
          kind: "TEXT",
          style: "PLAIN",
          html: "<p>Something worth reading.</p>",
        }),
      })
      .expect(200);
  }
  return { courseId, unitIds: units.map((unit) => unit.id) };
}

async function userId(email: string): Promise<string> {
  return (
    await fixture.owner.user.findFirstOrThrow({
      where: { tenantId: fixture.tenantId, email },
      select: { id: true },
    })
  ).id;
}

describe("starting from a template", () => {
  it("makes a self-paced course with its outline and a final quiz, as a draft", async () => {
    const response = await api()
      .post("/api/v1/courses/from-template")
      .set("Cookie", cleo)
      .send({ template: "SELF_PACED", title: "Handling Returns" })
      .expect(201);

    const { course, pathId } = CreatedFromTemplateSchema.parse(response.body);
    expect(pathId).toBeNull();
    expect(course).toMatchObject({
      title: "Handling Returns",
      status: "DRAFT",
      visibility: "ASSIGNED_ONLY",
      // Left out, the template's own.
      category: "General",
      completionRule: "ALL_UNITS",
      lessonsInOrder: false,
      dueInDays: null,
      unitCount: 3,
      instructorIds: [await userId(fixture.instructorEmail)],
    });
    expect(course.sections.map((section) => section.title)).toEqual([
      "Introduction",
      "The essentials",
      "Check your understanding",
    ]);
    expect(course.sections.at(-1)?.units.map((unit) => unit.type)).toEqual(["QUIZ"]);
    // The quiz is a real one, titled as its lesson.
    const quizUnit = course.sections.at(-1)!.units[0]!;
    await expect(
      fixture.owner.quiz.findFirstOrThrow({
        where: { unitId: quizUnit.id },
        select: { title: true },
      }),
    ).resolves.toEqual({ title: "Final quiz" });
    // Its lessons are the usual stand-ins, so the checklist still asks for them.
    const check = await api()
      .get(`/api/v1/courses/id/${course.id}/publish-check`)
      .set("Cookie", cleo)
      .expect(200);
    expect(PublishCheckSchema.parse(check.body).canPublish).toBe(false);
  });

  it("makes onboarding a course in order, due in two weeks, and a path for it", async () => {
    const response = await api()
      .post("/api/v1/courses/from-template")
      .set("Cookie", admin)
      .send({ template: "ONBOARDING", title: "Starting at Fixture" })
      .expect(201);

    const { course, pathId } = CreatedFromTemplateSchema.parse(response.body);
    expect(course).toMatchObject({
      category: "Onboarding",
      lessonsInOrder: true,
      dueInDays: 14,
      unitCount: 5,
    });
    expect(pathId).not.toBeNull();

    const path = await fixture.owner.learningPath.findUniqueOrThrow({
      where: { id: pathId! },
      select: {
        title: true,
        enforceOrder: true,
        courses: { select: { courseId: true, order: true } },
      },
    });
    expect(path).toEqual({
      title: "Starting at Fixture",
      enforceOrder: true,
      courses: [{ courseId: course.id, order: 0 }],
    });

    await fixture.owner.learningPath.delete({ where: { id: pathId! } });
  });

  it("refuses a template that does not exist yet, and a learner", async () => {
    await api()
      .post("/api/v1/courses/from-template")
      .set("Cookie", admin)
      .send({ template: "POLICY", title: "Sign this" })
      .expect(422);
    await api()
      .post("/api/v1/courses/from-template")
      .set("Cookie", learner)
      .send({ template: "SELF_PACED", title: "Mine" })
      .expect(403);
  });
});

describe("publishing and giving it to people in one step", () => {
  let mail: MemoryTransport;
  beforeAll(() => {
    mail = app.get<MemoryTransport>(MAIL_TRANSPORT);
  });

  it("publishes, enrols, and says how many will be emailed", async () => {
    const { courseId } = await publishableDraft(admin, "Assigned At Once");
    const ada = await userId(fixture.learnerEmail);
    const bo = await userId(fixture.otherLearnerEmail);
    // Bo has switched the email off: enrolled and told in the bell, not emailed.
    await fixture.owner.user.update({
      where: { id: bo },
      data: { notifyCourseAssigned: false },
    });

    try {
      const response = await api()
        .post(`/api/v1/courses/id/${courseId}/publish`)
        .set("Cookie", admin)
        .send({
          assign: {
            userIds: [ada, bo],
            groupIds: [],
            dueAt: "2027-01-31T00:00:00.000Z",
          },
        })
        .expect(200);

      const result = PublishResultSchema.parse(response.body);
      expect(result.course.status).toBe("PUBLISHED");
      expect(result).toMatchObject({ enrolledCount: 2, emailCount: 1 });

      const enrolments = await fixture.owner.enrollment.findMany({
        where: { courseId },
        select: { userId: true, source: true, dueAt: true },
        orderBy: { userId: "asc" },
      });
      expect(enrolments.map((row) => row.userId).sort()).toEqual([ada, bo].sort());
      expect(enrolments.every((row) => row.source === "MANUAL")).toBe(true);
      expect(enrolments[0]?.dueAt?.toISOString()).toBe("2027-01-31T00:00:00.000Z");

      // Through the ordinary mailer: the memory transport in tests, Mailpit
      // locally. Nothing here can reach a real inbox.
      await sendQueued();
      expect(mail.to(fixture.learnerEmail).map((email) => email.subject)).toContain(
        "New course: Assigned At Once",
      );
      expect(
        mail.to(fixture.otherLearnerEmail).map((email) => email.subject),
      ).not.toContain("New course: Assigned At Once");
    } finally {
      await fixture.owner.user.update({
        where: { id: bo },
        data: { notifyCourseAssigned: true },
      });
    }
  });

  it("publishes nothing when the enrolling fails, because it is one transaction", async () => {
    const { courseId } = await publishableDraft(admin, "All Or Nothing");

    const response = await api()
      .post(`/api/v1/courses/id/${courseId}/publish`)
      .set("Cookie", admin)
      .send({ assign: { userIds: [], groupIds: [], dueAt: null } })
      .expect(422);
    expect(response.body.message).toContain("one person");

    const course = await fixture.owner.course.findUniqueOrThrow({
      where: { id: courseId },
      select: { status: true },
    });
    expect(course.status).toBe("DRAFT");
  });

  it("only enrols on a course already published, without publishing it again", async () => {
    const { courseId } = await publishableDraft(admin, "Already Live");
    await api()
      .post(`/api/v1/courses/id/${courseId}/publish`)
      .set("Cookie", admin)
      .expect(200);

    const ada = await userId(fixture.learnerEmail);
    const response = await api()
      .post(`/api/v1/courses/id/${courseId}/publish`)
      .set("Cookie", admin)
      .send({ assign: { userIds: [ada], groupIds: [], dueAt: null } })
      .expect(200);
    expect(PublishResultSchema.parse(response.body).enrolledCount).toBe(1);

    // Once: the second call published nothing.
    await expect(
      fixture.owner.activityEvent.count({
        where: { targetId: courseId, action: "COURSE_PUBLISHED" },
      }),
    ).resolves.toBe(1);

    // And giving it again to somebody already on it enrols nobody new.
    const again = await api()
      .post(`/api/v1/courses/id/${courseId}/publish`)
      .set("Cookie", admin)
      .send({ assign: { userIds: [ada], groupIds: [], dueAt: null } })
      .expect(200);
    expect(PublishResultSchema.parse(again.body)).toMatchObject({
      enrolledCount: 0,
      emailCount: 0,
    });
  });
});

describe("the chosen lessons rule", () => {
  it("finishes a course once the chosen lessons are done, and keeps the others' rule", async () => {
    const { courseId, unitIds } = await publishableDraft(cleo, "Pick And Choose");
    const [first, second] = unitIds as [string, string];
    const ada = await userId(fixture.learnerEmail);
    await api()
      .post(`/api/v1/courses/id/${courseId}/publish`)
      .set("Cookie", cleo)
      .send({ assign: { userIds: [ada], groupIds: [], dueAt: null } })
      .expect(200);

    const enrollment = await fixture.owner.enrollment.findFirstOrThrow({
      where: { courseId, userId: ada },
      select: { id: true },
    });
    await fixture.owner.unitProgress.create({
      data: {
        enrollmentId: enrollment.id,
        unitId: first,
        tenantId: fixture.tenantId,
        status: "COMPLETED",
        completedAt: new Date(),
      },
    });

    // Every lesson counts until somebody says otherwise.
    const unticked = await api()
      .patch(`/api/v1/units/${second}`)
      .set("Cookie", cleo)
      .send({ countsTowardCompletion: false })
      .expect(200);
    const lessons = CourseDetailSchema.parse(unticked.body).sections[0]!.units;
    expect(lessons.map((unit) => unit.countsTowardCompletion)).toEqual([true, false]);

    // Under "all lessons", the unticked one still has to be done.
    const before = await fixture.owner.enrollment.findUniqueOrThrow({
      where: { id: enrollment.id },
      select: { status: true, progressPercent: true },
    });
    expect(before).toEqual({ status: "IN_PROGRESS", progressPercent: 50 });

    await api()
      .patch(`/api/v1/courses/id/${courseId}`)
      .set("Cookie", cleo)
      .send({ completionRule: "CHOSEN_UNITS" })
      .expect(200);

    const after = await fixture.owner.enrollment.findUniqueOrThrow({
      where: { id: enrollment.id },
      select: { status: true, progressPercent: true, completedAt: true },
    });
    expect(after.status).toBe("COMPLETED");
    expect(after.progressPercent).toBe(100);
    expect(after.completedAt).not.toBeNull();
  });
});
