import { describe, expect, it } from "vitest";

import { checkOutlinePlan } from "./outline";

const existing = { sectionIds: new Set(["s1", "s2"]), unitIds: new Set(["u1", "u2"]) };

describe("checkOutlinePlan", () => {
  it("lists what a plan keeps, in its order, leaving out what it makes", () => {
    expect(
      checkOutlinePlan(
        {
          modules: [
            { id: "s2", lessons: [{ id: "u2" }, { id: null }] },
            { id: null, lessons: [{ id: "u1" }] },
          ],
        },
        existing,
      ),
    ).toEqual({ keptSectionIds: ["s2"], keptUnitIds: ["u2", "u1"], problem: null });
  });

  it("refuses a module or a lesson that is not this course's", () => {
    expect(
      checkOutlinePlan({ modules: [{ id: "elsewhere", lessons: [] }] }, existing).problem,
    ).toBe("UNKNOWN_MODULE");
    expect(
      checkOutlinePlan(
        { modules: [{ id: null, lessons: [{ id: "elsewhere" }] }] },
        existing,
      ).problem,
    ).toBe("UNKNOWN_LESSON");
  });

  it("refuses a module or a lesson named twice", () => {
    expect(
      checkOutlinePlan(
        {
          modules: [
            { id: "s1", lessons: [] },
            { id: "s1", lessons: [] },
          ],
        },
        existing,
      ).problem,
    ).toBe("REPEATED");
    expect(
      checkOutlinePlan(
        { modules: [{ id: null, lessons: [{ id: "u1" }, { id: "u1" }] }] },
        existing,
      ).problem,
    ).toBe("REPEATED");
  });
});
