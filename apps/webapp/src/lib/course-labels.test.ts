import { describe, expect, it } from "vitest";

import {
  compareLevels,
  compareStages,
  labelOrNull,
  levelOptions,
  stageOptions,
} from "@/lib/course-labels";

/** A course's stage and level. DECISIONS 272, 277. */

describe("compareStages", () => {
  it("puts the suggested stages in journey order, not the alphabet's", () => {
    expect(
      ["4–6 Months", "First 90 Days", "Entry", "First 30 Days", "First 60 Days"].sort(
        compareStages,
      ),
    ).toEqual(["Entry", "First 30 Days", "First 60 Days", "First 90 Days", "4–6 Months"]);
  });

  it("puts an organisation's own after them, alphabetically, and ignores case", () => {
    expect(["Year two", "entry", "Annual", "First 30 Days"].sort(compareStages)).toEqual([
      "entry",
      "First 30 Days",
      "Annual",
      "Year two",
    ]);
  });
});

describe("compareLevels", () => {
  it("puts the words before the numbers, each in order, and an organisation's own last", () => {
    expect(
      ["Senior", "Level 2", "Advanced", "level 1", "Beginner", "Intermediate"].sort(
        compareLevels,
      ),
    ).toEqual(["Beginner", "Intermediate", "Advanced", "level 1", "Level 2", "Senior"]);
  });
});

describe("stageOptions and levelOptions", () => {
  it("offer the suggestions to an organisation that has none of its own", () => {
    expect(stageOptions([])).toEqual([
      "Entry",
      "First 30 Days",
      "First 60 Days",
      "First 90 Days",
      "4–6 Months",
    ]);
    expect(levelOptions([])).toEqual([
      "Beginner",
      "Intermediate",
      "Advanced",
      "Level 1",
      "Level 2",
      "Level 3",
    ]);
  });

  it("keep a level the organisation already uses, after the suggestions", () => {
    expect(levelOptions(["Probationary", "Beginner"])).toEqual([
      "Beginner",
      "Intermediate",
      "Advanced",
      "Level 1",
      "Level 2",
      "Level 3",
      "Probationary",
    ]);
  });

  it("keep the organisation's own spelling instead of a suggestion's", () => {
    const options = stageOptions(["entry", "Year two", " "]);
    expect(options).toContain("entry");
    expect(options).not.toContain("Entry");
    expect(options).toContain("Year two");
    expect(options).not.toContain("");
  });
});

describe("labelOrNull", () => {
  it("is null for a blank box and the trimmed value otherwise", () => {
    expect(labelOrNull("   ")).toBeNull();
    expect(labelOrNull(" Entry ")).toBe("Entry");
  });
});
