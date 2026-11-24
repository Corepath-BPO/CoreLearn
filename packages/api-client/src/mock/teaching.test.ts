// @vitest-environment node
import { describe, expect, it } from "vitest";
import { toId } from "@corelearn/contracts";

import { MockConfigStore, type Persona } from "./config";
import { MockApiClient } from "./mock-client";

/**
 * The instructor's view, as the API gives it (DECISIONS 216): their own
 * courses, the marking and progress on them, the paths they made — and the
 * instructor area's client working on the same data as the rest of the app.
 */

function client(persona: Persona = "INSTRUCTOR") {
  const config = new MockConfigStore({
    persona,
    latency: "fast",
    failNextRequest: false,
    emptyMode: false,
  });
  const api = new MockApiClient(config);
  return { api, config, teaching: api.forView("teaching") };
}

async function myId(api: MockApiClient): Promise<string> {
  return (await api.auth.me()).user.id;
}

describe("an instructor", () => {
  it("lists only the courses they teach", async () => {
    const { api } = client();
    const me = await myId(api);
    const { items } = await api.courses.list({ limit: 100 });

    expect(items.length).toBeGreaterThan(0);
    const all = await client("ADMIN").api.courses.list({ limit: 100 });
    expect(items.length).toBeLessThan(all.items.length);

    const taught = await Promise.all(items.map((course) => api.courses.byId(course.id)));
    expect(taught.every((course) => course.instructorIds.includes(toId(me)))).toBe(true);
  });

  it("makes paths from their own courses, and sees only theirs from the instructor area", async () => {
    const { api, teaching } = client();
    const mine = (await api.courses.list({ limit: 100 })).items[0]!;
    const all = await client("ADMIN").api.courses.list({ limit: 100 });
    const notMine = all.items.find(
      (course) => !(course.id === mine.id) && course.status === "PUBLISHED",
    )!;
    const save = (courseIds: string[]) =>
      teaching.paths.save({
        pathId: null,
        title: "My own path",
        description: "",
        courseIds: courseIds.map(toId),
        enforceOrder: false,
        certificateTemplateId: null,
      });

    const taughtIds = new Set(
      (await api.courses.list({ limit: 100 })).items.map((c) => c.id),
    );
    if (!taughtIds.has(notMine.id)) {
      await expect(save([notMine.id])).rejects.toThrow(/access/);
    }
    const saved = await save([mine.id]);

    expect((await teaching.paths.list()).map((path) => path.id)).toEqual([saved.id]);
    // Learners browse the same list, so outside the area it is everybody's.
    expect((await api.paths.list()).length).toBeGreaterThan(1);
  });
});

describe("the instructor area's client", () => {
  it("shows an administrator only the courses they teach", async () => {
    const { api, teaching } = client("ADMIN");
    const created = await api.courses.create({
      title: "Taught By The Admin",
      category: "Compliance",
      templateId: null,
    });

    const me = toId(await myId(api));
    const { items } = await teaching.courses.list({ limit: 100 });
    expect(items.map((course) => course.id)).toContain(created.id);
    const details = await Promise.all(items.map((course) => api.courses.byId(course.id)));
    expect(details.every((course) => course.instructorIds.includes(me))).toBe(true);
    expect(items.length).toBeLessThan(
      (await api.courses.list({ limit: 100 })).items.length,
    );
  });

  it("works on the same data as the client it came from", async () => {
    const { api, teaching } = client("ADMIN");
    const created = await teaching.courses.create({
      title: "Made In The Instructor Area",
      category: "Compliance",
      templateId: null,
    });

    // Made through one, there through the other — two copies would each
    // save over the other's changes.
    expect((await api.courses.byId(created.id)).title).toBe(
      "Made In The Instructor Area",
    );
  });
});
