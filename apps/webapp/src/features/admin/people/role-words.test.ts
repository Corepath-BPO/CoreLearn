import { describe, expect, it } from "vitest";

import { GIVEN_ROLES, aRole, asGivenRole, whatChanges } from "./role-words";

const said = (...change: Parameters<typeof whatChanges>) =>
  whatChanges(...change).join(" ");

describe("what a change of role says it does", () => {
  it("says nothing until a different role is chosen", () => {
    for (const role of GIVEN_ROLES) expect(whatChanges(role, role, true)).toEqual([]);
  });

  it("warns that only the owner can take an administrator back", () => {
    expect(said("INSTRUCTOR", "ADMIN", true)).toContain("Only you, as the owner");
    expect(said("LEARNER", "ADMIN", false)).toContain("You will not be able to");
  });

  it("says a loss applies straight away, and only a loss", () => {
    expect(said("ADMIN", "INSTRUCTOR", true)).toContain("straight away");
    expect(said("ADMIN", "LEARNER", true)).toContain("straight away");
    expect(said("INSTRUCTOR", "LEARNER", false)).toContain("straight away");
    expect(said("LEARNER", "INSTRUCTOR", false)).not.toContain("straight away");
  });

  it("says what happens to their courses when they can no longer teach", () => {
    expect(said("INSTRUCTOR", "LEARNER", false)).toContain("courses they teach stay");
    expect(said("ADMIN", "LEARNER", true)).toContain("courses they teach stay");
    expect(said("ADMIN", "INSTRUCTOR", true)).not.toContain("courses they teach stay");
  });
});

it("names a role as somebody would say it", () => {
  expect(GIVEN_ROLES.map(aRole)).toEqual([
    "a learner",
    "an instructor",
    "an administrator",
  ]);
  expect(asGivenRole("SUPER_ADMIN")).toBe("ADMIN");
});
