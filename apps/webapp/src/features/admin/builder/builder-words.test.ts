import { describe, expect, it } from "vitest";

import { categoryOptions } from "@/features/admin/builder/category-options";
import {
  ADD_ACTIVITIES,
  ADD_CONTENT,
  ADD_LESSON,
  lessonKind,
} from "@/features/admin/builder/unit-icons";

/** QA findings #5 and #28: the words the builder offers an author. */

describe("what Add makes", () => {
  it("offers the lesson builder first, by its name, and what it makes is a lesson", () => {
    expect([ADD_LESSON.label, ADD_LESSON.title, ADD_LESSON.type]).toEqual([
      "CoreTalentCraft",
      "New lesson",
      "TEXT",
    ]);
    expect(lessonKind(ADD_LESSON.type)).toBe("Lesson");
    // It opens asking how to start, which is the point of picking it.
    expect(ADD_LESSON.write).toBeUndefined();
  });

  it("offers each thing a lesson can start as, all of them lessons", () => {
    expect(ADD_CONTENT.map((kind) => [kind.label, kind.type])).toEqual([
      ["Reading", "TEXT"],
      ["Video", "VIDEO"],
      ["PDF", "PDF"],
      ["Audio", "AUDIO"],
      ["Embed", "EMBED"],
    ]);
    for (const kind of ADD_CONTENT) {
      expect(kind.title).toBe("New lesson");
      expect(lessonKind(kind.type)).toBe("Lesson");
    }
    // Only a Reading would otherwise be asked how to start.
    expect(ADD_CONTENT.filter((kind) => kind.write).map((kind) => kind.label)).toEqual([
      "Reading",
    ]);
  });

  it("offers a quiz, an assignment and a survey, each titled as itself", () => {
    expect(ADD_ACTIVITIES.map((kind) => [kind.label, kind.title])).toEqual([
      ["Quiz", "New quiz"],
      ["Assignment", "New assignment"],
      ["Survey", "New survey"],
    ]);
  });

  it("calls every page a lesson, whatever it leads with", () => {
    expect(lessonKind("TEXT")).toBe("Lesson");
    expect(lessonKind("VIDEO")).toBe("Lesson");
    expect(lessonKind("QUIZ")).toBe("Quiz");
  });
});

describe("categoryOptions", () => {
  it("offers every suggestion to an organisation with no categories yet", () => {
    const options = categoryOptions([]);
    expect(options).toContain("Health and safety");
    expect(options).toContain("Onboarding");
  });

  it("leaves out a suggestion about something the organisation already names", () => {
    const options = categoryOptions(["Safety", "Customer care"]);
    expect(options).toContain("Safety");
    expect(options).not.toContain("Health and safety");
    expect(options).not.toContain("Customer service");
    expect(options).toContain("Onboarding");
  });

  it("does not take a shared everyday word for the same subject", () => {
    expect(categoryOptions(["Soft skills"])).toContain("Technical skills");
  });

  it("keeps the organisation's own spelling, once, in order", () => {
    const options = categoryOptions(["sales", " sales ", "Onboarding"]);
    expect(options.filter((name) => name.toLowerCase() === "sales")).toEqual(["sales"]);
    expect(options.filter((name) => name === "Onboarding")).toHaveLength(1);
    expect(options).toEqual([...options].sort((a, b) => a.localeCompare(b)));
  });
});
