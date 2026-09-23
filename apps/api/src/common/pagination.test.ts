import { describe, expect, it } from "vitest";

import { decodeCursor, encodeCursor, paginate } from "./pagination.js";

/**
 * Cursor handling.
 *
 * A cursor arrives from the client, which means it arrives from a bookmark, a
 * shared link, or somebody editing the address bar. Most of these are about
 * that: nothing a client can put in a cursor should produce an error page, a
 * negative offset, or a page size the database was not asked for.
 */

describe("decoding a cursor", () => {
  it("starts at the beginning when there is none", () => {
    expect(decodeCursor(undefined)).toEqual({ skip: 0, take: 20 });
    expect(decodeCursor(null)).toEqual({ skip: 0, take: 20 });
  });

  it("round-trips an offset", () => {
    expect(decodeCursor(encodeCursor(40))).toEqual({ skip: 40, take: 20 });
  });

  it("honours a limit", () => {
    expect(decodeCursor(null, 5)).toEqual({ skip: 0, take: 5 });
  });

  it("caps the limit, whatever was asked for", () => {
    // The schema rejects anything over 100 before this is reached, so this is
    // the second line rather than the first — it exists because a service can
    // call in directly without going through a controller.
    expect(decodeCursor(null, 5000).take).toBe(100);
  });

  it("refuses a limit below one", () => {
    // take: 0 would return an empty page forever and look like "no results".
    expect(decodeCursor(null, 0).take).toBe(1);
    expect(decodeCursor(null, -10).take).toBe(1);
  });

  it.each([
    ["not base64 at all", "!!!!"],
    ["base64 of a word", Buffer.from("banana").toString("base64url")],
    ["a negative offset", Buffer.from("-40").toString("base64url")],
    ["a fractional offset", Buffer.from("3.5").toString("base64url")],
    ["something enormous", Buffer.from("1e400").toString("base64url")],
  ])("starts from the beginning for %s rather than failing", (_label, cursor) => {
    // A mangled cursor in a bookmarked URL should show the first page. An
    // error page would be technically defensible and practically useless.
    expect(decodeCursor(cursor).skip).toBe(0);
  });
});

describe("building a page", () => {
  it("offers a next cursor while there is more", () => {
    const page = paginate(["a", "b"], 10, { skip: 0, take: 2 });

    expect(page.total).toBe(10);
    expect(page.nextCursor).not.toBeNull();
    expect(decodeCursor(page.nextCursor).skip).toBe(2);
  });

  it("stops at the end rather than offering an empty page", () => {
    // nextCursor null is how a client knows to stop. Returning a cursor that
    // leads to zero rows costs every consumer one wasted request.
    const page = paginate(["i", "j"], 10, { skip: 8, take: 2 });
    expect(page.nextCursor).toBeNull();
  });

  it("stops when a page comes back short", () => {
    const page = paginate(["a"], 1, { skip: 0, take: 20 });
    expect(page.nextCursor).toBeNull();
  });

  it("stops on an empty result", () => {
    const page = paginate([], 0, { skip: 0, take: 20 });
    expect(page).toEqual({ items: [], nextCursor: null, total: 0 });
  });
});
