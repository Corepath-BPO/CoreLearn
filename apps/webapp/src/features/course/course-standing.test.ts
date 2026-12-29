import { describe, expect, it } from "vitest";

import { courseStanding } from "./course-standing";

const catalog = { status: "PUBLISHED", visibility: "CATALOG" } as const;
const learner = {
  course: catalog,
  isEnrolled: false,
  buildsCourses: false,
  selfEnrolmentEnabled: true,
};

describe("courseStanding", () => {
  it("lets a learner join a catalog course when the organisation does", () => {
    expect(courseStanding(learner)).toBe("join");
    expect(courseStanding({ ...learner, selfEnrolmentEnabled: false })).toBe("assigned");
  });

  it("offers no joining where the API would refuse it", () => {
    for (const course of [
      { ...catalog, visibility: "ASSIGNED_ONLY" as const },
      { ...catalog, status: "ARCHIVED" as const },
    ]) {
      expect(courseStanding({ ...learner, course })).toBe("assigned");
    }
  });

  it("is enrolled whatever else is true or not known yet", () => {
    expect(
      courseStanding({
        course: { status: "ARCHIVED", visibility: "ASSIGNED_ONLY" },
        isEnrolled: true,
        buildsCourses: undefined,
        selfEnrolmentEnabled: undefined,
      }),
    ).toBe("enrolled");
  });

  it("previews for somebody who builds courses, and does not offer to enrol them", () => {
    expect(courseStanding({ ...learner, buildsCourses: true })).toBe("preview");
  });

  it("says nothing until it knows", () => {
    expect(courseStanding({ ...learner, isEnrolled: undefined })).toBe("unknown");
    expect(courseStanding({ ...learner, buildsCourses: undefined })).toBe("unknown");
    expect(courseStanding({ ...learner, selfEnrolmentEnabled: undefined })).toBe(
      "unknown",
    );
  });
});
