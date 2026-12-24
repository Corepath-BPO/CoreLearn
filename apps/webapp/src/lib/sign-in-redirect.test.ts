// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  handoffUrl,
  isPublicPath,
  readHandoff,
  safeReturnPath,
  signInPathFor,
} from "./sign-in-redirect";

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
    // Where the bare domain hands somebody off to, before they have a session.
    "/login/continue",
    "/forgot-password",
    "/reset-password",
    "/invite/tok_123",
    "/verify/NW-5HD1-9R6T",
  ])("%s does not", (path) => {
    expect(isPublicPath(path)).toBe(true);
  });

  it.each([
    "/",
    "/learning",
    "/admin",
    "/admin/users/usr_001",
    "/learn/safety/unt_1",
    // The design-system pages: a 404 in production, and nobody's front door.
    "/dev/kitchen-sink",
  ])("%s does", (path) => {
    expect(isPublicPath(path)).toBe(false);
  });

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

/**
 * The hop from the bare domain to an organisation's address. The token is a
 * credential for a minute, so it travels where servers never see it.
 */
describe("handing off to an organisation's address", () => {
  it("goes to the continue page there, with the token in the fragment", () => {
    const url = new URL(
      handoffUrl("http://northwind.localhost:3001", "tok-123", "/admin/courses/crs_1"),
    );

    expect(url.origin).toBe("http://northwind.localhost:3001");
    expect(url.pathname).toBe("/login/continue");
    // Nothing a server would log: no query string at all.
    expect(url.search).toBe("");
    expect(readHandoff(url.hash)).toEqual({
      token: "tok-123",
      next: "/admin/courses/crs_1",
    });
  });

  it("carries a destination with its own query string intact", () => {
    const next = "/admin/users?status=INVITED&page=2";
    const url = new URL(handoffUrl("https://acme.corelearn.app", "t", next));
    expect(readHandoff(url.hash).next).toBe(next);
  });

  it("leaves the destination out when there is none", () => {
    const url = new URL(handoffUrl("https://acme.corelearn.app", "t", null));
    expect(readHandoff(url.hash)).toEqual({ token: "t", next: null });
  });

  it("reads nothing out of a fragment that has nothing", () => {
    expect(readHandoff("")).toEqual({ token: null, next: null });
    expect(readHandoff("#token=")).toEqual({ token: null, next: null });
  });

  it("does not vouch for the destination, which the far end checks", () => {
    // Whatever arrives here could have been typed by anybody; safeReturnPath
    // is what makes it a path of ours, on the far side as on this one.
    const url = new URL(handoffUrl("https://acme.corelearn.app", "t", "//evil.example"));
    expect(safeReturnPath(readHandoff(url.hash).next)).toBe("/");
  });
});
