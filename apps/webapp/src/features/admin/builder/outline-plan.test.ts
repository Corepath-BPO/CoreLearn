import { describe, expect, it } from "vitest";
import type { CourseDetail } from "@corelearn/contracts";

import {
  changesOutline,
  contentsLine,
  draftOf,
  lessonsRemovedBy,
  modulesRemovedBy,
  newDraftLesson,
  newLessonCount,
  requestOf,
  totalsLine,
  type DraftModule,
} from "./outline-plan";

/** DECISIONS 276: the outline planner's list and what it sends. */

function keys() {
  let n = 0;
  return () => `k${String((n += 1))}`;
}

/**
 * Only what the planner reads of a course: its modules, and each lesson's id,
 * title and type.
 */
function courseOf(
  sections: { id: string; title: string; units: [string, string, string][] }[],
): CourseDetail {
  return {
    sections: sections.map((section) => ({
      id: section.id,
      title: section.title,
      units: section.units.map(([id, title, type]) => ({ id, title, type })),
    })),
  } as unknown as CourseDetail;
}

const empty = courseOf([]);

const built = courseOf([
  {
    id: "sec_one",
    title: "One",
    units: [
      ["unt_a", "A", "TEXT"],
      ["unt_b", "B", "QUIZ"],
    ],
  },
  { id: "sec_two", title: "Two", units: [["unt_c", "C", "VIDEO"]] },
]);

describe("draftOf", () => {
  it("opens an empty course on one module with one lesson to type in", () => {
    const draft = draftOf(empty, keys());
    expect(draft).toHaveLength(1);
    expect(draft[0]?.lessons).toHaveLength(1);
    expect(draft[0]?.title).toBe("");
  });

  it("opens a built course as it is, each lesson as its kind", () => {
    const draft = draftOf(built, keys());
    expect(draft.map((module) => module.lessons.map((lesson) => lesson.type))).toEqual([
      ["TEXT", "QUIZ"],
      ["TEXT"],
    ]);
  });
});

describe("requestOf", () => {
  it("leaves out new lessons nobody typed in, and names a blank module by its place", () => {
    const make = keys();
    const draft: DraftModule[] = [
      {
        key: make(),
        id: null,
        title: "  ",
        lessons: [
          { ...newDraftLesson(make()), title: "Welcome" },
          newDraftLesson(make()),
        ],
      },
      { key: make(), id: null, title: "", lessons: [newDraftLesson(make())] },
    ];
    expect(requestOf(draft)).toEqual([
      {
        id: null,
        title: "Module 1",
        lessons: [{ id: null, title: "Welcome", type: "TEXT" }],
      },
    ]);
  });

  it("keeps an existing lesson's name if its title is cleared", () => {
    const draft = draftOf(built, keys());
    const first = draft[0]?.lessons[0];
    if (first) first.title = "";
    expect(requestOf(draft)[0]?.lessons[0]?.title).toBe("A");
  });
});

describe("what the list changes", () => {
  it("changes nothing when opened and left alone", () => {
    expect(changesOutline(built, requestOf(draftOf(built, keys())))).toBe(false);
    expect(changesOutline(empty, requestOf(draftOf(empty, keys())))).toBe(false);
  });

  it("names the lessons and modules a list leaves out", () => {
    const draft = draftOf(built, keys()).slice(0, 1);
    const request = requestOf(draft);
    expect(changesOutline(built, request)).toBe(true);
    expect(lessonsRemovedBy(built, request).map((lesson) => lesson.title)).toEqual(["C"]);
    expect(modulesRemovedBy(built, request)).toEqual(["Two"]);
  });
});

describe("the words under the list", () => {
  const request = requestOf([
    {
      key: "m1",
      id: null,
      title: "Start",
      lessons: [
        { ...newDraftLesson("l1"), title: "Welcome" },
        { ...newDraftLesson("l2"), title: "Check", type: "QUIZ" },
      ],
    },
    {
      key: "m2",
      id: null,
      title: "Finish",
      lessons: [{ ...newDraftLesson("l3"), title: "Tell us", type: "SURVEY" }],
    },
  ]);

  it("counts modules and lessons", () => {
    expect(totalsLine(request)).toBe("2 modules · 3 lessons");
    expect(newLessonCount(request)).toBe(3);
  });

  it("says each kind there is", () => {
    expect(contentsLine(request)).toBe("2 modules, 1 lesson, 1 quiz and 1 survey");
    expect(contentsLine(request.slice(0, 1).map((m) => ({ ...m, lessons: [] })))).toBe(
      "1 module, 0 lessons",
    );
  });
});
