import { describe, expect, it } from "vitest";

import {
  centsFromDollars,
  dollarsFieldValue,
  formatDollars,
  peopleCount,
  staffPermissionsFor,
  UpdateWebsitePricingRequestSchema,
} from "./console";

describe("centsFromDollars", () => {
  it("reads a price the way people type one", () => {
    expect(centsFromDollars("4")).toBe(400);
    expect(centsFromDollars("4.5")).toBe(450);
    expect(centsFromDollars("4.50")).toBe(450);
    expect(centsFromDollars("4.")).toBe(400);
    expect(centsFromDollars(" $12.05 ")).toBe(1205);
    expect(centsFromDollars("999.99")).toBe(99_999);
    expect(centsFromDollars("0")).toBe(0);
  });

  it("reads nothing else", () => {
    for (const text of ["", "four", "4.505", "1000", "-4", "4,50", "$", "1e2"]) {
      expect(centsFromDollars(text)).toBeNull();
    }
  });
});

describe("formatDollars", () => {
  it("drops the cents only when there are none", () => {
    expect(formatDollars(400)).toBe("$4");
    expect(formatDollars(450)).toBe("$4.50");
    expect(formatDollars(405)).toBe("$4.05");
    expect(formatDollars(120_000)).toBe("$1,200");
    expect(formatDollars(0)).toBe("$0");
  });

  it("round-trips through the price field", () => {
    for (const cents of [1, 99, 400, 450, 1205, 99_999]) {
      expect(centsFromDollars(dollarsFieldValue(cents))).toBe(cents);
    }
  });
});

describe("peopleCount", () => {
  it("counts people in words a sentence can use", () => {
    expect(peopleCount(1)).toBe("1 person");
    expect(peopleCount(10)).toBe("10 people");
    expect(peopleCount(1000)).toBe("1,000 people");
  });
});

describe("UpdateWebsitePricingRequestSchema", () => {
  it("takes a price above nothing and a free plan of one to a thousand", () => {
    expect(
      UpdateWebsitePricingRequestSchema.safeParse({ teamPriceCents: 400, freeUpTo: 10 })
        .success,
    ).toBe(true);
    for (const body of [
      { teamPriceCents: 0, freeUpTo: 10 },
      { teamPriceCents: 100_000, freeUpTo: 10 },
      { teamPriceCents: 4.5, freeUpTo: 10 },
      { teamPriceCents: 400, freeUpTo: 0 },
      { teamPriceCents: 400, freeUpTo: 1001 },
      { teamPriceCents: "400", freeUpTo: 10 },
      { freeUpTo: 10 },
    ]) {
      const parsed = UpdateWebsitePricingRequestSchema.safeParse(body);
      expect(parsed.success).toBe(false);
      // Every refusal is a sentence somebody can act on, not zod's default.
      for (const issue of parsed.error?.issues ?? []) {
        expect(issue.message).toMatch(/^Enter /);
      }
    }
  });
});

describe("who may change the prices", () => {
  it("is managers and super admins; viewers only look", () => {
    expect(staffPermissionsFor("SUPER_ADMIN")).toEqual(
      expect.arrayContaining(["pricing:view", "pricing:edit"]),
    );
    expect(staffPermissionsFor("MANAGER")).toEqual(
      expect.arrayContaining(["pricing:view", "pricing:edit"]),
    );
    expect(staffPermissionsFor("VIEWER")).toContain("pricing:view");
    expect(staffPermissionsFor("VIEWER")).not.toContain("pricing:edit");
  });
});
