import { describe, expect, it } from "vitest";
import { PermissionSchema } from "@corelearn/contracts";

import {
  abilityFor,
  asCourse,
  asPath,
  canViewAsLearner,
  permissionsFor,
} from "./permissions.js";

/**
 * The permission matrix, and the one rule that is not flat.
 *
 * The list `/auth/me` returns is what the UI hides buttons from, and the
 * ability is what the API enforces with. These tests are mostly about those
 * two agreeing, because the failure when they disagree is the specific one
 * the permission list exists to prevent: an interface offering somebody an
 * action that fails when they take it.
 */

const admin = { id: "usr_admin", role: "ADMIN" as const };
const instructor = { id: "usr_teacher", role: "INSTRUCTOR" as const };
const learner = { id: "usr_learner", role: "LEARNER" as const };
const superAdmin = { id: "usr_super", role: "SUPER_ADMIN" as const };

describe("what each role may do", () => {
  it("gives an admin every permission the contract defines", () => {
    // Not a hand-written list of sixteen: asserting against the contract's own
    // options means a permission added there without a rule here fails, rather
    // than quietly never being granted to anybody.
    expect(permissionsFor(admin).sort()).toEqual([...PermissionSchema.options].sort());
  });

  it("gives a super admin at least everything an admin has", () => {
    /*
     * Phase 1's mock gave SUPER_ADMIN an empty list — a super administrator
     * who could do nothing. No persona used the role so nothing showed it up.
     * This is the test that would have.
     */
    const theirs = new Set(permissionsFor(superAdmin));
    for (const permission of permissionsFor(admin)) {
      expect(theirs.has(permission)).toBe(true);
    }
  });

  it("gives a learner nothing administrative", () => {
    expect(permissionsFor(learner)).toEqual([]);
  });

  it("gives an instructor their courses, paths, enrolments, marking and reports", () => {
    expect(permissionsFor(instructor).sort()).toEqual(
      [
        "course:create",
        "course:edit",
        "course:publish",
        "enrollment:manage",
        "path:manage",
        "report:view",
        "submission:grade",
      ].sort(),
    );
  });

  it("lets an instructor manage the paths they made and no others", () => {
    const ability = abilityFor(instructor);
    expect(ability.can("manage", asPath({ createdById: instructor.id }))).toBe(true);
    expect(ability.can("manage", asPath({ createdById: "usr_other" }))).toBe(false);
    expect(ability.can("manage", asPath({ createdById: null }))).toBe(false);
  });

  it("does not let an instructor manage people or settings", () => {
    const theirs = permissionsFor(instructor);
    expect(theirs).not.toContain("user:invite");
    expect(theirs).not.toContain("user:deactivate");
    expect(theirs).not.toContain("group:manage");
    expect(theirs).not.toContain("settings:manage");
    expect(theirs).not.toContain("course:delete");
  });
});

describe("an instructor's course rule, which is not flat", () => {
  it("reports edit as available at the subject level", () => {
    // What the UI reads. An instructor does have an Edit button; it is not
    // hidden because some courses are not theirs.
    expect(permissionsFor(instructor)).toContain("course:edit");
  });

  it("allows editing a course they teach", () => {
    const ability = abilityFor(instructor);
    const theirs = asCourse({ instructorIds: [instructor.id, "usr_other"] });

    expect(ability.can("edit", theirs)).toBe(true);
    expect(ability.can("publish", theirs)).toBe(true);
  });

  it("refuses a course they do not teach", () => {
    // The check the API makes before saving, and the whole reason the rules
    // are an ability rather than a list of strings.
    const ability = abilityFor(instructor);
    const someoneElses = asCourse({ instructorIds: ["usr_other"] });

    expect(ability.can("edit", someoneElses)).toBe(false);
    expect(ability.can("publish", someoneElses)).toBe(false);
  });

  it("lets an admin edit any course, theirs or not", () => {
    const ability = abilityFor(admin);
    expect(ability.can("edit", asCourse({ instructorIds: [] }))).toBe(true);
    expect(ability.can("edit", asCourse({ instructorIds: ["usr_other"] }))).toBe(true);
  });

  it("refuses a learner even on a course listing them, which cannot happen", () => {
    const ability = abilityFor(learner);
    expect(ability.can("edit", asCourse({ instructorIds: [learner.id] }))).toBe(false);
  });
});

describe("dropping into the learner view", () => {
  it("is offered to everyone who has another view to drop out of", () => {
    expect(canViewAsLearner("ADMIN")).toBe(true);
    expect(canViewAsLearner("INSTRUCTOR")).toBe(true);
    expect(canViewAsLearner("SUPER_ADMIN")).toBe(true);
  });

  it("is not offered to a learner, who is already there", () => {
    expect(canViewAsLearner("LEARNER")).toBe(false);
  });
});
