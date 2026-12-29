// @vitest-environment node
import { describe, expect, it } from "vitest";
import { toId, type LearnerHome } from "@corelearn/contracts";

import { MockConfigStore } from "./config";
import { MockApiClient } from "./mock-client";

/**
 * The learner's To do list in the demo. The order itself is `toDoList`, tested
 * in the contracts; this is that the mock hands it the right rows, as
 * `me.integration.test.ts` does for the API.
 */

function client() {
  const config = new MockConfigStore({
    persona: "LEARNER",
    latency: "fast",
    failNextRequest: false,
    emptyMode: false,
  });
  return { api: new MockApiClient(config), config };
}

const slugs = (home: LearnerHome) => home.todo.map((row) => row.course.slug);
const rowFor = (home: LearnerHome, slug: string) =>
  home.todo.find((row) => row.course.slug === slug);

describe("the To do list on the demo's learner home", () => {
  it("is every unfinished course, most urgent first", async () => {
    const { api } = client();
    const home = await api.me.home();

    expect(slugs(home)).toEqual([
      "data-privacy-basics", // three days late
      "workplace-safety-essentials", // due in two days
      "fire-safety-and-evacuation", // due in six
      "handling-difficult-conversations", // no date
    ]);
    expect(home.todo.map((row) => row.nextAction)).toEqual([
      "RESUME",
      "RESUME",
      "START",
      "START",
    ]);
    // The lesson it goes to is the one the course page goes to.
    for (const row of home.todo) {
      const enrolled = await api.enrollments.forCourse(row.course.slug);
      expect(row.nextUnitId).toBe(enrolled?.nextUnitId);
    }
  });

  it("says when a certificate runs out, only inside the reminder window", async () => {
    const { api } = client();
    const home = await api.me.home();

    // In 21 days, of the organisation's 30.
    expect(rowFor(home, "fire-safety-and-evacuation")?.renewBy).not.toBeNull();
    // Ran out 35 days ago.
    expect(rowFor(home, "data-privacy-basics")?.renewBy).toBeNull();
    // Finished, and its certificate has most of a year left.
    expect(slugs(home)).not.toContain("new-hire-onboarding");
  });

  it("moves a course up, and says Resume, once a lesson of it is opened", async () => {
    const { api } = client();
    const courses = (await api.courses.list({ limit: 100 })).items;
    const before = await api.me.home();
    const other = courses.find(
      (course) =>
        course.status === "PUBLISHED" &&
        course.visibility === "CATALOG" &&
        before.recommended.some((r) => r.id === course.id),
    );
    expect(other, "a catalogue course to join").toBeDefined();

    // Newly joined, so ahead of the other course with no date…
    const joined = await api.enrollments.selfEnrol(toId(other!.id));
    const undated = (home: LearnerHome) =>
      home.todo.filter((row) => row.enrollment.dueAt === null).map((r) => r.course.slug);
    const old = rowFor(before, "handling-difficult-conversations")!;
    if (joined.enrollment.dueAt === null) {
      expect(undated(await api.me.home())[0]).toBe(other!.slug);
    }

    // …until that one is opened.
    await api.progress.record({
      enrollmentId: toId(old.enrollment.id),
      unitId: toId(old.nextUnitId!),
    });
    const after = await api.me.home();
    expect(undated(after)[0]).toBe(old.course.slug);
    expect(rowFor(after, old.course.slug)?.nextAction).toBe("RESUME");
  });

  it("is empty for somebody new", async () => {
    const { api, config } = client();
    config.set({ persona: "NEW_LEARNER" });
    expect((await api.me.home()).todo).toEqual([]);
  });
});
