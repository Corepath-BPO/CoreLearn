import { describe, expect, it } from "vitest";

import { editedCourseId } from "./navigation";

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
