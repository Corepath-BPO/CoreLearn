import { describe, expect, it } from "vitest";

import {
  CourseStatusSchema,
  EnrollmentStatusSchema,
  QuestionTypeSchema,
  RoleSchema,
  UnitTypeSchema,
} from "./enums";
import {
  ApiErrorSchema,
  AssetPathSchema,
  EmailSchema,
  SlugSchema,
  UrlSchema,
  paginated,
} from "./primitives";
import {
  AcceptInviteRequestSchema,
  LoginRequestSchema,
  ResetPasswordRequestSchema,
} from "./auth";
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

describe("UrlSchema", () => {
  it.each([
    "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8",
    "http://localhost:4000/media/clip.mp4",
    "HTTPS://Example.com/Upper",
  ])("accepts %s", (url) => {
    expect(UrlSchema.parse(url)).toBe(url);
  });

  // Each of these is a valid URL to the WHATWG parser, and each ends up in an
  // iframe's or a player's `src`.
  it.each([
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "ftp://example.com/file",
  ])("rejects %s", (url) => {
    expect(UrlSchema.safeParse(url).success).toBe(false);
  });
});

describe("AssetPathSchema", () => {
  it.each([
    "/samples/guide.pdf",
    "/a",
    "https://cdn.example.com/x.png",
    "http://localhost/x",
    "/samples/a guide.pdf",
  ])("accepts %s", (value) => {
    expect(AssetPathSchema.safeParse(value).success).toBe(true);
  });

  // Each of these is another site's address to a browser, not a path on ours.
  it.each([
    "//other-host/x",
    "/\\other-host/x",
    // Browsers delete tabs and newlines from a URL, leaving `//evil.example/x`.
    "/\t/evil.example/x",
    "/\n/evil.example/x",
    "/\r/evil.example/x",
    "javascript:alert(1)",
    "samples/x.pdf",
    "",
  ])("refuses %s", (value) => {
    expect(AssetPathSchema.safeParse(value).success).toBe(false);
  });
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

/**
 * The brief's voice rules apply to validation messages, which are the copy
 * people hit most often. Zod's defaults ("Invalid email address", "Too small:
 * expected string to have >=1 characters") are exactly the vague, technical
 * wording those rules rule out, so anything a form surfaces gets checked here.
 */
describe("validation messages are written, not defaulted", () => {
  const ZOD_DEFAULTS = [
    /^Invalid/i,
    /^Too small/i,
    /^Too big/i,
    /^Required$/i,
    /^Expected/i,
  ];

  function messagesFor(schema: z.ZodType, value: unknown): string[] {
    const result = schema.safeParse(value);
    return result.success ? [] : result.error.issues.map((issue) => issue.message);
  }

  it.each([
    ["LoginRequest", LoginRequestSchema, { email: "nope", password: "" }],
    [
      "ResetPasswordRequest",
      ResetPasswordRequestSchema,
      { token: "t", password: "short", confirmPassword: "" },
    ],
    [
      "AcceptInviteRequest",
      AcceptInviteRequestSchema,
      { token: "t", firstName: "", lastName: "", password: "short", confirmPassword: "" },
    ],
  ])("%s says something useful", (_name, schema, value) => {
    const messages = messagesFor(schema, value);
    expect(messages.length).toBeGreaterThan(0);

    for (const message of messages) {
      for (const pattern of ZOD_DEFAULTS) {
        expect(message, `"${message}" is a zod default`).not.toMatch(pattern);
      }
    }
  });

  it("tells someone what a valid email looks like", () => {
    expect(messagesFor(EmailSchema, "nope")[0]).toContain("you@company.com");
  });

  it("names the mismatched field when passwords differ", () => {
    const result = ResetPasswordRequestSchema.safeParse({
      token: "t",
      password: "a-long-enough-password",
      confirmPassword: "something-else-entirely",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(["confirmPassword"]);
      expect(result.error.issues[0]?.message).toBe("Those passwords do not match");
    }
  });
});
