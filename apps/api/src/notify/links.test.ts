import { describe, expect, it } from "vitest";

import { appUrlFor, dateFormatFor, isoDay, isoWeek } from "./links.js";

/**
 * Addresses and dates in emails.
 *
 * The ISO week is what keeps an overdue reminder to once a week, so its edge
 * cases — weeks that straddle a year — are the ones that would turn "weekly"
 * into "twice in one week" or "skipped a week" without anybody noticing.
 */

describe("this organisation's app", () => {
  it("puts the slug in the address when the address has a place for it", () => {
    expect(appUrlFor({ WEBAPP_URL: "https://{tenant}.corelearn.app" }, "northwind")).toBe(
      "https://northwind.corelearn.app",
    );
  });

  it("uses the address as it is when it has none", () => {
    expect(appUrlFor({ WEBAPP_URL: "http://localhost:3001/" }, "northwind")).toBe(
      "http://localhost:3001",
    );
  });
});

describe("ISO weeks", () => {
  it.each([
    ["2026-10-22T12:00:00Z", "2026-W43"],
    // Monday and Sunday of the same week agree.
    ["2026-10-19T00:00:00Z", "2026-W43"],
    ["2026-10-25T23:59:59Z", "2026-W43"],
    // 1 January 2026 is a Thursday, so it is in week 1 of 2026.
    ["2026-01-01T12:00:00Z", "2026-W01"],
    // 1 January 2027 is a Friday, so it is still in the last week of 2026.
    ["2027-01-01T12:00:00Z", "2026-W53"],
    // 31 December 2024 is a Tuesday in week 1 of 2025.
    ["2024-12-31T12:00:00Z", "2025-W01"],
  ])("%s is %s", (date, week) => {
    expect(isoWeek(new Date(date))).toBe(week);
  });
});

describe("dates", () => {
  it("reads as a person would write it, in the installation's time zone", () => {
    const midnightUtc = new Date("2026-10-24T00:00:00Z");
    expect(dateFormatFor("UTC")(midnightUtc)).toBe("24 October 2026");
    // The same instant is still the 23rd in Chicago.
    expect(dateFormatFor("America/Chicago")(midnightUtc)).toBe("23 October 2026");
  });

  it("keys by calendar day", () => {
    expect(isoDay(new Date("2026-10-24T18:30:00Z"))).toBe("2026-10-24");
  });
});
