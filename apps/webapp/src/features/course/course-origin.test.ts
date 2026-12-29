import { describe, expect, it } from "vitest";

import {
  courseHomeHref,
  courseHref,
  courseOrigin,
  defaultOrigin,
  readRememberedOrigins,
} from "./course-origin";

describe("courseOrigin", () => {
  it("reads back what courseHref wrote", () => {
    const from = (href: string) =>
      new URL(href, "http://x").searchParams.get("from") ?? undefined;

    expect(courseHref("fire-safety", "catalog")).toBe(
      "/courses/fire-safety?from=catalog",
    );
    expect(courseOrigin(from(courseHref("fire-safety", "catalog")))).toEqual({
      href: "/catalog",
      label: "Catalog",
    });
    expect(courseOrigin(from(courseHref("fire-safety", "path:first-30-days")))).toEqual({
      href: "/paths/first-30-days",
      label: "Learning path",
    });
  });

  it.each([
    undefined,
    "",
    "somewhere",
    "constructor",
    "https://example.com",
    "//example.com",
    "path:",
    "path://example.com",
    "path:../admin",
  ])("knows no place called %s", (from) => {
    expect(courseOrigin(from)).toBeNull();
  });

  it("falls back to the list the course is in", () => {
    expect(defaultOrigin(false).href).toBe("/learning");
    expect(defaultOrigin(true).href).toBe("/catalog");
  });
});

describe("courseHomeHref", () => {
  it("says where the course was opened from when that is a known place", () => {
    expect(courseHomeHref("fire-safety", "path:first-30-days")).toBe(
      "/courses/fire-safety?from=path:first-30-days",
    );
    expect(courseHomeHref("fire-safety", "notes")).toBe(
      "/courses/fire-safety?from=notes",
    );
  });

  it.each([null, "", "somewhere", "//example.com", "path:../admin"])(
    "leaves the address plain for %s",
    (from) => {
      expect(courseHomeHref("fire-safety", from)).toBe("/courses/fire-safety");
    },
  );
});

describe("readRememberedOrigins", () => {
  it("keeps only places it understands", () => {
    expect(
      readRememberedOrigins(
        JSON.stringify({ a: "catalog", b: "https://example.com", c: 4, d: "path:intro" }),
      ),
    ).toEqual({ a: "catalog", d: "path:intro" });
  });

  it.each([null, "", "not json", "[]", "null", '"catalog"'])(
    "reads %s as nothing remembered",
    (raw) => {
      expect(readRememberedOrigins(raw)).toEqual({});
    },
  );
});
