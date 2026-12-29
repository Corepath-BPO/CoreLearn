import { describe, expect, it } from "vitest";
import type { Certificate, EnrolledCourse } from "@corelearn/contracts";

import { actionOf, expiredCourses, nextHref, renewalAdvice } from "@/lib/learner-next";

/** Where a course's button goes (DECISIONS 322) and what has expired. */

function course(
  overrides: Partial<EnrolledCourse["enrollment"]> = {},
  nextUnitId: string | null = "unit-3",
): EnrolledCourse {
  return {
    enrollment: {
      status: "IN_PROGRESS",
      progressPercent: 40,
      ...overrides,
    } as EnrolledCourse["enrollment"],
    course: { id: "course-1", slug: "fire-safety" } as EnrolledCourse["course"],
    nextUnitTitle: null,
    nextUnitId: nextUnitId as EnrolledCourse["nextUnitId"],
  };
}

function certificate(courseId: string, issuedAt: string, expiresAt: string | null) {
  return { courseId, issuedAt, expiresAt } as Certificate;
}

describe("nextHref", () => {
  it("opens the lesson to resume for a started course", () => {
    expect(nextHref(course(), "RESUME", "home")).toBe("/learn/fire-safety/unit-3");
  });

  it("opens the course home the first time, to renew, to review, and with no lesson", () => {
    expect(nextHref(course(), "START", "home")).toBe("/courses/fire-safety?from=home");
    expect(nextHref(course(), "RENEW", "home")).toBe("/courses/fire-safety?from=home");
    expect(nextHref(course(), "REVIEW", "learning")).toBe(
      "/courses/fire-safety?from=learning",
    );
    expect(nextHref(course({}, null), "RESUME", "home")).toBe(
      "/courses/fire-safety?from=home",
    );
  });
});

describe("actionOf", () => {
  it("is Start, Resume or Review from the enrolment", () => {
    expect(actionOf(course({ status: "NOT_STARTED", progressPercent: 0 }))).toBe("START");
    expect(actionOf(course({ status: "OVERDUE", progressPercent: 10 }))).toBe("RESUME");
    expect(actionOf(course({ status: "COMPLETED", progressPercent: 100 }))).toBe(
      "REVIEW",
    );
  });
});

describe("renewalAdvice", () => {
  it("says to wait for the certificate to expire, whoever has to act next", () => {
    expect(renewalAdvice("RENEW")).toBe(
      "Once it expires, ask your administrator to reopen the course.",
    );
    for (const action of ["START", "RESUME"] as const) {
      expect(renewalAdvice(action)).toBe(
        "To get a new one, finish the course after this one expires.",
      );
    }
  });
});

describe("expiredCourses", () => {
  const now = new Date("2026-12-29T12:00:00Z");

  it("lists a course whose newest certificate has run out", () => {
    const expired = expiredCourses(
      [certificate("a", "2025-01-01T00:00:00Z", "2026-12-01T00:00:00Z")],
      now,
    );
    expect([...expired.keys()]).toEqual(["a"]);
  });

  it("leaves out one earned again, one still valid, and one that never runs out", () => {
    const expired = expiredCourses(
      [
        certificate("a", "2024-01-01T00:00:00Z", "2025-01-01T00:00:00Z"),
        certificate("a", "2026-06-01T00:00:00Z", "2027-06-01T00:00:00Z"),
        certificate("b", "2026-01-01T00:00:00Z", "2027-01-01T00:00:00Z"),
        certificate("c", "2026-01-01T00:00:00Z", null),
      ],
      now,
    );
    expect(expired.size).toBe(0);
  });
});
