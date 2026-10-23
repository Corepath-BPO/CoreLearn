// @vitest-environment node
import { describe, expect, it } from "vitest";

import { readFilter, searchWithFilter } from "./use-filter-param";

/**
 * A filter read from, and written to, the address bar.
 *
 * The address is the one input on the page anybody can edit, so reading it is
 * the half with something to get wrong.
 */

const NONE = "__all__";
const STATUSES = ["ACTIVE", "INVITED", "DEACTIVATED"] as const;

describe("reading a filter from the address", () => {
  it("takes a value the screen offers", () => {
    expect(readFilter("INVITED", STATUSES, NONE)).toBe("INVITED");
  });

  it.each([
    ["nothing", null],
    ["an empty value", ""],
    ["a value in the wrong case", "invited"],
    ["a value the screen does not offer", "BANNED"],
    ["the sentinel itself", NONE],
  ])("treats %s as no filter", (_name, raw) => {
    expect(readFilter(raw, STATUSES, NONE)).toBe(NONE);
  });
});

describe("writing one back", () => {
  it("sets it", () => {
    expect(searchWithFilter("", "status", "INVITED", NONE)).toBe("?status=INVITED");
  });

  it("replaces the one that was there and keeps the others", () => {
    expect(searchWithFilter("role=ADMIN&status=ACTIVE", "status", "INVITED", NONE)).toBe(
      "?role=ADMIN&status=INVITED",
    );
  });

  it("removes it rather than writing 'all' into the address", () => {
    expect(searchWithFilter("status=INVITED", "status", NONE, NONE)).toBe("");
    expect(searchWithFilter("role=ADMIN&status=INVITED", "status", NONE, NONE)).toBe(
      "?role=ADMIN",
    );
  });
});
