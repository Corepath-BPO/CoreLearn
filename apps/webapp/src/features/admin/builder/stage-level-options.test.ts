import { describe, expect, it } from "vitest";

import {
  compareLevels,
  compareStages,
  labelOrNull,
  levelOptions,
  stageOptions,
} from "@/features/admin/builder/stage-level-options";

/** A course's stage and level. DECISIONS 272. */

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
  it("puts Probationary before Regular", () => {
    expect(["Senior", "Regular", "Probationary"].sort(compareLevels)).toEqual([
      "Probationary",
      "Regular",
      "Senior",
    ]);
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
    expect(levelOptions([])).toEqual(["Probationary", "Regular"]);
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
