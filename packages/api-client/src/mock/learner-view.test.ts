// @vitest-environment node
import { describe, expect, it } from "vitest";
import { WITHHELD_PAGE_TEXT, toId, type CourseDetail } from "@corelearn/contracts";

import { MockConfigStore } from "./config";
import { MockApiClient } from "./mock-client";
import { buildSeed } from "./seed";

const store = buildSeed();

/**
 * The course detail as a learner gets it, the same on the mock as on the API
 * (DECISIONS 315): a lesson not open yet, or any lesson of an assigned-only
 * course they are not on, comes without its content.
 */

function client() {
  const config = new MockConfigStore({
    persona: "ADMIN",
    latency: "fast",
    failNextRequest: false,
    emptyMode: false,
  });
  const api = new MockApiClient(config);
  const as = (persona: "ADMIN" | "LEARNER") => {
    config.set({ persona });
    return api;
  };
  return { api, as };
}

const units = (course: CourseDetail) =>
  course.sections.flatMap((section) => section.units);

const withheld = (course: CourseDetail) =>
  units(course).filter((unit) =>
    JSON.stringify(unit.content).includes(WITHHELD_PAGE_TEXT),
  );

describe("the course detail, for a learner", () => {
  it("leaves out the content of lessons that have not opened yet", async () => {
    const { api, as } = client();
    const courses = (await api.courses.list({ limit: 100 })).items;
    // A published catalogue course the learner can join, with pages after its first.
    let chosen: CourseDetail | undefined;
    for (const summary of courses) {
      if (summary.status !== "PUBLISHED" || summary.visibility !== "CATALOG") continue;
      const detail = await api.courses.bySlug(summary.slug);
      if (
        units(detail)
          .slice(1)
          .some((unit) => unit.content.type === "PAGE")
      ) {
        chosen = detail;
        break;
      }
    }
    expect(chosen, "a catalogue course with pages to lock").toBeDefined();
    const course = chosen!;
    await api.courses.update(toId(course.id), { lessonsInOrder: true });

    const learner = as("LEARNER");
    await learner.enrollments.selfEnrol(toId(course.id)).catch(() => undefined);
    const seen = await learner.courses.bySlug(course.slug);
    const locked = units(seen).filter((unit) => unit.isLocked);

    expect(locked.length).toBeGreaterThan(0);
    for (const unit of locked) {
      if (unit.content.type === "PAGE") {
        expect(unit.content.blocks).toEqual([
          { id: "withheld", kind: "TEXT", style: "NOTE", html: WITHHELD_PAGE_TEXT },
        ]);
      }
    }
    // What is open still has its own content.
    for (const unit of units(seen).filter((candidate) => !candidate.isLocked)) {
      expect(JSON.stringify(unit.content)).not.toContain(WITHHELD_PAGE_TEXT);
    }

    // The author, previewing, still sees all of it.
    const author = as("ADMIN");
    expect(withheld(await author.courses.bySlug(course.slug))).toEqual([]);
  });

  it("leaves out every lesson's content of an assigned-only course they are not on", async () => {
    const { api, as } = client();
    const learnerId = store.personaUserIds.LEARNER;
    const onIt = new Set(
      store.enrollments.filter((e) => e.userId === learnerId).map((e) => e.courseId),
    );
    const target = store.courses.find(
      (course) =>
        course.status === "PUBLISHED" &&
        !onIt.has(course.id) &&
        store.sections.some(
          (section) =>
            section.courseId === course.id &&
            section.units.some((unit) => unit.content.type === "PAGE"),
        ),
    );
    expect(target, "a published course the learner is not on").toBeDefined();
    await api.courses.update(toId(target!.id), { visibility: "ASSIGNED_ONLY" });

    const seen = await as("LEARNER").courses.bySlug(target!.slug);
    expect(units(seen).length).toBeGreaterThan(0);
    for (const unit of units(seen)) {
      expect(unit.isLocked).toBe(false);
      if (unit.content.type === "PAGE") {
        expect(JSON.stringify(unit.content)).toContain(WITHHELD_PAGE_TEXT);
      }
      if (unit.content.type === "SURVEY") expect(unit.content.questions).toEqual([]);
    }

    // An author previewing it still sees all of it.
    const course = await as("ADMIN").courses.bySlug(target!.slug);
    expect(withheld(course)).toEqual([]);
  });
});
