import { describe, expect, it } from "vitest";

import { invitation } from "./messages.js";

/** The invitation's first line, which names who, where and for whom. */
const opening = (input: { productName: string; inviterName: string | null }) =>
  invitation({
    ...input,
    organisationName: "Northwind Group",
    link: "https://example.test/invite/x",
    expiresAt: new Date("2026-11-05T00:00:00Z"),
    date: (date) => date.toISOString().slice(0, 10),
  }).lines[0];

describe("the invitation's opening line", () => {
  it("names the person, the platform and the organisation", () => {
    expect(opening({ productName: "Northwind Academy", inviterName: "Sam Lee" })).toBe(
      "Sam Lee has set you up with an account on Northwind Academy, where Northwind Group runs its training.",
    );
  });

  it("does not repeat a name the organisation also uses for its platform", () => {
    expect(opening({ productName: "Northwind Group", inviterName: "Sam Lee" })).toBe(
      "Sam Lee has set you up with an account for Northwind Group's training.",
    );
  });

  it("is from the organisation when nobody in particular sent it", () => {
    expect(opening({ productName: "Northwind Academy", inviterName: null })).toBe(
      "Northwind Group has set you up with an account on Northwind Academy, where it runs its training.",
    );
    expect(opening({ productName: "Northwind Group", inviterName: null })).toBe(
      "Northwind Group has set you up with an account for its training.",
    );
  });
});
