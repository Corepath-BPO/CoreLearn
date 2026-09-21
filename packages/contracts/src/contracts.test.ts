import { describe, expect, it } from "vitest";

import {
  CourseStatusSchema,
  EnrollmentStatusSchema,
  QuestionTypeSchema,
  RoleSchema,
  UnitTypeSchema,
} from "./enums";
import { ApiErrorSchema, SlugSchema, paginated } from "./primitives";
import { z } from "zod";

const ENUMS = [
  ["Role", RoleSchema],
  ["CourseStatus", CourseStatusSchema],
  ["UnitType", UnitTypeSchema],
  ["QuestionType", QuestionTypeSchema],
  ["EnrollmentStatus", EnrollmentStatusSchema],
] as const;

describe("enums", () => {
  it.each(ENUMS)("%s accepts every one of its own options", (_name, schema) => {
    for (const option of schema.options) {
      expect(schema.parse(option)).toBe(option);
    }
  });

  it.each(ENUMS)("%s has no duplicate options", (_name, schema) => {
    expect(new Set(schema.options).size).toBe(schema.options.length);
  });

  it("rejects a value outside the enum", () => {
    expect(RoleSchema.safeParse("OWNER").success).toBe(false);
  });
});

describe("SlugSchema", () => {
  it.each(["new-hire-onboarding", "data-privacy-basics", "safety"])(
    "accepts %s",
    (slug) => {
      expect(SlugSchema.parse(slug)).toBe(slug);
    },
  );

  it.each(["New-Hire", "trailing-", "double--hyphen", "has space"])(
    "rejects %s",
    (slug) => {
      expect(SlugSchema.safeParse(slug).success).toBe(false);
    },
  );
});

describe("paginated", () => {
  const page = paginated(z.object({ id: z.string() }));

  it("parses a well-formed page", () => {
    const parsed = page.parse({
      items: [{ id: "course_1" }],
      nextCursor: null,
      total: 1,
    });
    expect(parsed.items).toHaveLength(1);
    expect(parsed.nextCursor).toBeNull();
  });

  it("requires nextCursor to be present, even when null", () => {
    expect(page.safeParse({ items: [], total: 0 }).success).toBe(false);
  });

  it("rejects a negative total", () => {
    expect(page.safeParse({ items: [], nextCursor: null, total: -1 }).success).toBe(
      false,
    );
  });
});

describe("ApiErrorSchema", () => {
  it("carries field errors when present", () => {
    const parsed = ApiErrorSchema.parse({
      code: "VALIDATION_FAILED",
      message: "Check the highlighted fields.",
      fieldErrors: { email: ["That email is already in use."] },
    });
    expect(parsed.fieldErrors?.email).toEqual(["That email is already in use."]);
  });

  it("works without field errors", () => {
    expect(
      ApiErrorSchema.parse({
        code: "NOT_FOUND",
        message: "That course no longer exists.",
      }).fieldErrors,
    ).toBeUndefined();
  });
});
