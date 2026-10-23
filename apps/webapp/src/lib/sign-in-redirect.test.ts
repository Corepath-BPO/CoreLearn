// @vitest-environment node
import { describe, expect, it } from "vitest";

import { isPublicPath, safeReturnPath, signInPathFor } from "./sign-in-redirect";

/**
 * The redirect to sign in, and the redirect back.
 *
 * The way back is the half worth testing hard. `?next=` is an address anybody
 * can put in a link, and a sign-in page that forwards to wherever it is told
 * is an open redirect: a phishing email can send somebody to our real sign-in
 * page, have them sign in for real, and then hand them to a copy of it.
 */

describe("which pages need a session", () => {
  it.each([
    "/login",
    "/forgot-password",
    "/reset-password",
    "/invite/tok_123",
    "/verify/NW-5HD1-9R6T",
    "/dev/kitchen-sink",
  ])("%s does not", (path) => {
    expect(isPublicPath(path)).toBe(true);
  });

  it.each(["/", "/learning", "/admin", "/admin/users/usr_001", "/learn/safety/unt_1"])(
    "%s does",
    (path) => {
      expect(isPublicPath(path)).toBe(false);
    },
  );

  it("matches a whole segment, not a prefix of one", () => {
    expect(isPublicPath("/loginx")).toBe(false);
    expect(isPublicPath("/verify-everything")).toBe(false);
  });
});

describe("sending somebody to sign in", () => {
  it("carries where they were going", () => {
    expect(signInPathFor("/admin/users", "?status=INVITED")).toBe(
      "/login?next=%2Fadmin%2Fusers%3Fstatus%3DINVITED",
    );
  });

  it("does not bother for the home page", () => {
    expect(signInPathFor("/", "")).toBe("/login");
  });
});

describe("sending them back", () => {
  it("goes where they were going", () => {
    expect(safeReturnPath("/admin/users?status=INVITED")).toBe(
      "/admin/users?status=INVITED",
    );
    expect(safeReturnPath("/learn/safety/unt_1#notes")).toBe("/learn/safety/unt_1#notes");
  });

  it.each([
    ["nothing", null],
    ["an empty string", ""],
    ["another site", "https://evil.example/login"],
    ["a protocol-relative address", "//evil.example"],
    ["a backslash the browser reads as a slash", "/\\evil.example"],
    ["a tab the browser strips", "/\t/evil.example"],
    ["a script", "javascript:alert(1)"],
    ["a relative path", "admin"],
    ["the sign-in page itself", "/login?next=/admin"],
  ])("goes home instead of to %s", (_name, next) => {
    expect(safeReturnPath(next)).toBe("/");
  });
});
