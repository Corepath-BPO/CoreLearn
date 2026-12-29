import { describe, expect, it } from "vitest";

import {
  LEARNER_MOBILE_MORE,
  LEARNER_MOBILE_NAV,
  LEARNER_NAV,
  LEARNER_SECONDARY_NAV,
  editedCourseId,
} from "./navigation";

describe("editedCourseId", () => {
  it("is the course in the address of its editor, in both working areas", () => {
    expect(editedCourseId("/admin/courses/crs_1")).toBe("crs_1");
    expect(editedCourseId("/teach/courses/crs_1")).toBe("crs_1");
    expect(editedCourseId("/teach/courses/crs_1/")).toBe("crs_1");
  });

  it.each([
    "/admin",
    "/admin/courses",
    "/admin/courses/",
    "/teach/courses",
    "/teach/paths/path_1",
    "/admin/users/usr_1",
    "/admin/courses/crs_1/history",
    // The learner's own page for a course.
    "/courses/fire-safety",
  ])("is null at %s", (pathname) => {
    expect(editedCourseId(pathname)).toBeNull();
  });
});

describe("the learner's main navigation", () => {
  it("has Certificates beside Paths, and not again in the avatar menu (COR-5 Q7)", () => {
    expect(LEARNER_NAV.map((item) => item.label)).toEqual([
      "Home",
      "My learning",
      "Catalog",
      "Paths",
      "Certificates",
    ]);
    expect(LEARNER_SECONDARY_NAV.map((item) => item.label)).not.toContain("Certificates");
  });

  it("keeps the phone bar to three tabs and More, with nothing lost between them", () => {
    expect(LEARNER_MOBILE_NAV).toHaveLength(3);
    expect([...LEARNER_MOBILE_NAV, ...LEARNER_MOBILE_MORE]).toEqual(LEARNER_NAV);
  });
});
