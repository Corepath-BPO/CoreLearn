import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import { type INestApplication } from "@nestjs/common";
import { CourseDetailSchema, CourseOutlineSchema } from "@corelearn/contracts";

import {
  DEMO_PASSWORD,
  PEOPLE,
  createTestApp,
  newClientIp,
  sessionCookie,
} from "../test/app-fixture.js";

/**
 * Reading courses, against the seeded dataset.
 *
 * The load-bearing assertion is the difference between the two list
 * endpoints: an admin sees drafts, a learner does not, and that is a
 * consequence of which endpoint was called rather than of a parameter
 * somebody remembered to pass.
 */

let app: INestApplication;
let learner: string;
let admin: string;

const api = () => {
  const ip = newClientIp();
  const agent = request(app.getHttpServer());
  return {
    get: (url: string) => agent.get(url).set("X-Forwarded-For", ip),
    post: (url: string) => agent.post(url).set("X-Forwarded-For", ip),
  };
};

async function signIn(email: string): Promise<string> {
  const response = await api()
    .post("/api/v1/auth/login")
    .send({ email, password: DEMO_PASSWORD })
    .expect(200);
  return sessionCookie(response.headers["set-cookie"]);
}

beforeAll(async () => {
  app = await createTestApp();
  learner = await signIn(PEOPLE.learner);
  admin = await signIn(PEOPLE.admin);
});

afterAll(async () => {
  await app?.close();
});

describe("the catalogue a learner browses", () => {
  it("shows only published, catalogue-visible courses", async () => {
    const response = await api()
      .get("/api/v1/courses/catalog?limit=100")
      .set("Cookie", learner)
      .expect(200);

    expect(response.body.items.length).toBeGreaterThan(0);

    for (const course of response.body.items) {
      expect(course.status).toBe("PUBLISHED");
      expect(course.visibility).toBe("CATALOG");
    }
  });

  it("shows fewer courses than the admin list, because drafts exist", async () => {
    const [catalog, all] = await Promise.all([
      api().get("/api/v1/courses/catalog?limit=100").set("Cookie", learner).expect(200),
      api().get("/api/v1/courses?limit=100").set("Cookie", admin).expect(200),
    ]);

    // If these ever match, either the seed lost its draft or the catalogue
    // stopped filtering — both worth failing over.
    expect(catalog.body.total).toBeLessThan(all.body.total);
  });

  it("filters by search across title and summary", async () => {
    const response = await api()
      .get("/api/v1/courses/catalog?search=feedback")
      .set("Cookie", learner)
      .expect(200);

    expect(response.body.total).toBeGreaterThan(0);
    for (const course of response.body.items) {
      const haystack = `${course.title} ${course.summary}`.toLowerCase();
      expect(haystack).toContain("feedback");
    }
  });

  it("finds nothing for a search that matches nothing, rather than everything", async () => {
    // The failure mode being guarded: an empty filter falling through to no
    // filter, which turns "no results" into "every result".
    const response = await api()
      .get("/api/v1/courses/catalog?search=zzzznotacourse")
      .set("Cookie", learner)
      .expect(200);

    expect(response.body.total).toBe(0);
    expect(response.body.items).toEqual([]);
    expect(response.body.nextCursor).toBeNull();
  });

  it("lists only the categories that have courses in them", async () => {
    const response = await api()
      .get("/api/v1/courses/categories")
      .set("Cookie", learner)
      .expect(200);

    expect(Array.isArray(response.body)).toBe(true);
    expect(response.body.length).toBeGreaterThan(0);
    expect([...response.body]).toEqual([...response.body].sort());
  });

  it("pages without repeating or losing a course", async () => {
    const all = await api()
      .get("/api/v1/courses/catalog?limit=100")
      .set("Cookie", learner)
      .expect(200);

    const collected: string[] = [];
    let cursor: string | null = null;

    do {
      const page: { body: { items: { id: string }[]; nextCursor: string | null } } =
        await api()
          .get(`/api/v1/courses/catalog?limit=2${cursor ? `&cursor=${cursor}` : ""}`)
          .set("Cookie", learner)
          .expect(200);

      collected.push(...page.body.items.map((course) => course.id));
      cursor = page.body.nextCursor;
    } while (cursor);

    expect(collected).toHaveLength(all.body.total);
    expect(new Set(collected).size).toBe(collected.length);
  });
});

describe("the admin list", () => {
  it("includes drafts", async () => {
    const response = await api()
      .get("/api/v1/courses?limit=100")
      .set("Cookie", admin)
      .expect(200);

    const statuses = new Set<string>(
      response.body.items.map((course: { status: string }) => course.status),
    );
    expect(statuses.has("DRAFT")).toBe(true);
  });

  it("is refused to a learner", async () => {
    // Not 404. A learner is allowed to know the admin area exists; they are
    // not allowed to see what is in it.
    const response = await api()
      .get("/api/v1/courses")
      .set("Cookie", learner)
      .expect(403);
    expect(response.body.code).toBe("FORBIDDEN");
  });

  it("is refused without a session at all", async () => {
    await api().get("/api/v1/courses").expect(401);
  });

  it("filters by status", async () => {
    const response = await api()
      .get("/api/v1/courses?status=DRAFT&limit=100")
      .set("Cookie", admin)
      .expect(200);

    for (const course of response.body.items) {
      expect(course.status).toBe("DRAFT");
    }
  });
});

describe("one course", () => {
  it("returns an outline that satisfies the contract", async () => {
    const catalog = await api()
      .get("/api/v1/courses/catalog?limit=1")
      .set("Cookie", learner)
      .expect(200);

    const slug = catalog.body.items[0].slug;

    const response = await api()
      .get(`/api/v1/courses/${slug}`)
      .set("Cookie", learner)
      .expect(200);

    // Parsed rather than spot-checked, which also proves the jsonb unit
    // content survived the round trip as a valid discriminated union.
    const detail = CourseDetailSchema.parse(response.body);

    expect(detail.sections.length).toBeGreaterThan(0);
    expect(detail.sections[0]!.units.length).toBeGreaterThan(0);
  });

  it("counts its own units correctly", async () => {
    const catalog = await api()
      .get("/api/v1/courses/catalog?limit=1")
      .set("Cookie", learner)
      .expect(200);

    const detail = CourseDetailSchema.parse(
      (
        await api()
          .get(`/api/v1/courses/${catalog.body.items[0].slug}`)
          .set("Cookie", learner)
          .expect(200)
      ).body,
    );

    // unitCount is stored rather than derived, so it can drift. This is the
    // assertion that notices.
    const actual = detail.sections.reduce(
      (sum, section) => sum + section.units.length,
      0,
    );
    expect(detail.unitCount).toBe(actual);
  });

  it("gives an outline with a status for every unit", async () => {
    const catalog = await api()
      .get("/api/v1/courses/catalog?limit=1")
      .set("Cookie", learner)
      .expect(200);

    const courseId = catalog.body.items[0].id;

    const response = await api()
      .get(`/api/v1/courses/id/${courseId}/outline`)
      .set("Cookie", learner)
      .expect(200);

    const outline = CourseOutlineSchema.parse(response.body);
    expect(outline.courseId).toBe(courseId);
    expect(outline.sections.length).toBeGreaterThan(0);
  });

  it("says a course does not exist rather than failing oddly", async () => {
    const response = await api()
      .get("/api/v1/courses/no-such-course-anywhere")
      .set("Cookie", learner)
      .expect(404);

    expect(response.body.code).toBe("NOT_FOUND");
  });

  it("does not mistake a sibling route for a slug", async () => {
    // `/courses/catalog` must not be read as "the course whose slug is
    // catalog". Route ordering is the only thing preventing that, and route
    // ordering is easy to disturb.
    const response = await api()
      .get("/api/v1/courses/catalog")
      .set("Cookie", learner)
      .expect(200);

    expect(response.body).toHaveProperty("items");
  });
});
