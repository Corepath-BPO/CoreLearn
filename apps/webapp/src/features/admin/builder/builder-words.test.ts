import { describe, expect, it } from "vitest";

import { categoryOptions } from "@/features/admin/builder/category-options";
import { ADD_KINDS, lessonKind } from "@/features/admin/builder/unit-icons";

/** QA findings #5 and #28: the words the builder offers an author. */

describe("what Add makes", () => {
  it("offers a lesson, a quiz, an assignment and a survey, each titled as itself", () => {
    expect(ADD_KINDS.map((kind) => [kind.label, kind.title])).toEqual([
      ["Lesson", "New lesson"],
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
