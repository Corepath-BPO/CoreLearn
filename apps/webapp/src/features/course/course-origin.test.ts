import { describe, expect, it } from "vitest";

import { courseHref, courseOrigin, defaultOrigin } from "./course-origin";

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
