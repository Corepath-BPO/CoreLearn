import {
  AbilityBuilder,
  createMongoAbility,
  subject,
  type ForcedSubject,
  type MongoAbility,
} from "@casl/ability";
import { PermissionSchema, type Permission, type Role } from "@corelearn/contracts";

/**
 * What each role may do, defined once and read two ways.
 *
 * `/auth/me` returns a flat list of permissions that the UI uses to decide
 * which buttons to draw. The API enforces the same rules per request. Those
 * have to be the same rules, or the interface offers people actions that fail
 * — which is the specific failure the permission list was added to prevent.
 *
 * So both come from one CASL ability. `permissionsFor` asks it which
 * subject-level actions are possible at all; `can` asks it about a particular
 * object. That distinction is the point of using an ability rather than a
 * list: an instructor may edit *a* course, which is what the UI needs to know
 * to show an Edit button, but only *their* courses, which is what the API
 * needs to know before saving one.
 */

export type AppAction =
  | "manage"
  | "create"
  | "edit"
  | "publish"
  | "delete"
  | "invite"
  | "deactivate"
  | "grade"
  | "view"
  | "export";

/**
 * The fields a rule can be conditional on, per subject.
 *
 * Only `course` and `path` have any, and only because instructors are limited
 * to their own. A subject with no shape is just its name — a rule about it is
 * either granted or not, with nothing to match against.
 */
export type CourseShape = {
  instructorIds: readonly string[];
};

export type PathShape = {
  createdById: string | null;
};

/**
 * A subject is its name, or an actual object tagged with that name.
 *
 * This pairing is what lets `can("edit", "course")` answer the flat
 * subject-level question for the UI while `can("edit", subject("course", row))`
 * answers the specific one for the API — from the same rules. Without the
 * `ForcedSubject` half, CASL has no field types to check a condition against
 * and `{ instructorIds: ... }` is a type error.
 */
export type AppSubjectName =
  | "all"
  | "course"
  | "path"
  | "user"
  | "group"
  | "enrollment"
  | "submission"
  | "report"
  | "certificate"
  | "gamification"
  | "settings";

export type AppSubject =
  | AppSubjectName
  | (CourseShape & ForcedSubject<"course">)
  | (PathShape & ForcedSubject<"path">);

export type AppAbility = MongoAbility<[AppAction, AppSubject]>;

/**
 * Tags a row so CASL knows which rules apply to it.
 *
 * A plain object from Prisma carries no type information CASL can read, so
 * `can("edit", courseRow)` would match nothing. This is the re-export of
 * CASL's own helper, named for what it is used for here.
 */
export function asCourse(course: CourseShape): CourseShape & ForcedSubject<"course"> {
  return subject("course", course);
}

export function asPath(path: PathShape): PathShape & ForcedSubject<"path"> {
  return subject("path", path);
}

/**
 * The shape a permission string already has: `subject:action`.
 *
 * Splitting rather than maintaining a lookup table means a permission added to
 * the contract needs no second registration here — it either matches a rule or
 * it does not.
 */
function split(permission: Permission): [AppAction, AppSubjectName] {
  const [name, action] = permission.split(":");
  return [action as AppAction, name as AppSubjectName];
}

/** Everything an organisation administrator runs. */
const ADMIN_SUBJECTS: AppSubjectName[] = [
  "course",
  "path",
  "user",
  "group",
  "enrollment",
  "submission",
  "report",
  "certificate",
  "gamification",
  "settings",
];

export type AbilityActor = {
  id: string;
  role: Role;
};

export function abilityFor(actor: AbilityActor): AppAbility {
  const { can, build } = new AbilityBuilder<AppAbility>(createMongoAbility);

  switch (actor.role) {
    case "SUPER_ADMIN":
      /*
       * Everything. Note this differs from the phase 1 mock, which gave
       * SUPER_ADMIN an empty permission list — a super administrator who could
       * do nothing at all. No persona used that role, so nothing ever showed
       * it up. Carrying the bug forward for fidelity would have been the wrong
       * kind of faithful.
       */
      can("manage", "all");
      break;

    case "ADMIN":
      can("manage", ADMIN_SUBJECTS);
      break;

    case "INSTRUCTOR":
      /*
       * Instructors own their courses and their marking, and can see reports
       * on them — but not people management and not organisation settings.
       */
      can("create", "course");

      /*
       * Only courses they teach. The condition is matched against the course
       * being acted on, so the flat list still says "edit: yes" — an
       * instructor does have an Edit button, just not on everything.
       */
      can(["edit", "publish"], "course", { instructorIds: { $in: [actor.id] } });

      /*
       * Their own learning paths, and enrolling people on what they teach.
       * Like the course rule, which ones is decided against the row — here by
       * the services, through `RequestContext.teacherId()`. DECISIONS 216.
       */
      can("manage", "path", { createdById: actor.id });
      can("manage", "enrollment");

      // Marking and reports, on their own courses only. DECISIONS 216.
      can("grade", "submission");
      can("view", "report");
      break;

    case "LEARNER":
      // Nothing administrative. A learner's own enrolments, notes and
      // attempts are theirs by identity rather than by permission — they are
      // reached through /me, not through a rule here.
      break;
  }

  return build();
}

/**
 * The list `/auth/me` returns.
 *
 * Subject-level, deliberately: "can this person edit any course" rather than
 * "can they edit this one". It drives which controls exist, and a control that
 * is sometimes usable should exist and sometimes be disabled, not flicker in
 * and out of the page.
 */
export function permissionsFor(actor: AbilityActor): Permission[] {
  const ability = abilityFor(actor);

  return PermissionSchema.options.filter((permission) => {
    // `name`, not `subject` — CASL's own `subject()` helper is imported above
    // and shadowing it here would be quietly confusing.
    const [action, name] = split(permission);
    return ability.can(action, name);
  });
}

/** Admins and instructors can drop into the learner view at any time. */
export function canViewAsLearner(role: Role): boolean {
  return role === "SUPER_ADMIN" || role === "ADMIN" || role === "INSTRUCTOR";
}

/**
 * Whoever holds one of these builds courses, and so may see a draft — its
 * course page and, as a preview, its lessons — and open any lesson without
 * being enrolled. DECISIONS 200, 204.
 */
export const COURSE_EDITING: readonly Permission[] = [
  "course:create",
  "course:edit",
  "course:publish",
  "course:delete",
];
