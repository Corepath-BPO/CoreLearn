import type { ChangeRoleRequest, Role } from "@corelearn/contracts";

/** A role somebody here can be given. */
export type GivenRole = ChangeRoleRequest["role"];

/** Least first: the role nobody regrets handing out by accident. */
export const GIVEN_ROLES: readonly GivenRole[] = ["LEARNER", "INSTRUCTOR", "ADMIN"];

export const ROLE_NAME: Record<GivenRole, string> = {
  LEARNER: "Learner",
  INSTRUCTOR: "Instructor",
  ADMIN: "Administrator",
};

export const ROLE_DOES: Record<GivenRole, string> = {
  LEARNER: "Takes courses.",
  INSTRUCTOR:
    "Builds and teaches their own courses, marks work and sees progress on them.",
  ADMIN: "Runs the organisation: people, every course, reports and settings.",
};

/** SUPER_ADMIN is no longer given to anybody, and does what an administrator does. */
export function asGivenRole(role: Role): GivenRole {
  return role === "SUPER_ADMIN" ? "ADMIN" : role;
}

/** "a learner", "an instructor". */
export function aRole(role: GivenRole): string {
  return `${role === "LEARNER" ? "a" : "an"} ${ROLE_NAME[role].toLowerCase()}`;
}

/**
 * What a change does, a sentence to a line, for whoever is about to make it.
 *
 * The words follow the permissions in the API's `permissions.ts` and what
 * `UsersService.changeRole` leaves alone. DECISIONS 313.
 */
export function whatChanges(
  from: GivenRole,
  to: GivenRole,
  viewerIsOwner: boolean,
): string[] {
  if (from === to) return [];
  const rank = (role: GivenRole) => GIVEN_ROLES.indexOf(role);
  const lines: string[] = [];

  if (to === "ADMIN") {
    lines.push(
      "They can see and change everything here: people, every course, reports and settings.",
      viewerIsOwner
        ? "Only you, as the owner, can change this back or deactivate them."
        : "Only the owner can change this back or deactivate them. You will not be able to.",
    );
  } else if (rank(to) > rank(from)) {
    lines.push(
      "They can build courses, mark work and see progress on the courses they teach.",
      "To give them somebody else's course to teach, tick them under “Who teaches it” in that course's settings.",
    );
  } else {
    lines.push(
      from === "INSTRUCTOR"
        ? "They can no longer build courses, mark work or see other people's progress."
        : to === "INSTRUCTOR"
          ? "They can no longer manage people, groups, settings or courses they do not teach."
          : "They can no longer manage people, courses, reports or settings.",
      "This applies straight away, even if they are signed in.",
    );
    if (to === "LEARNER") {
      lines.push(
        "Any courses they teach stay as they are, with their learners and marks. An administrator can choose somebody else to teach them.",
      );
    }
  }

  lines.push("Their own courses, points and certificates as a learner do not change.");
  return lines;
}
