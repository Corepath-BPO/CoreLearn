import {
  Books,
  Certificate,
  ChartBar,
  ClipboardText,
  Compass,
  GearSix,
  GraduationCap,
  House,
  Medal,
  NotePencil,
  Path,
  SlidersHorizontal,
  Trophy,
  UserPlus,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";
import type { Route } from "next";
import type { Permission, Role, TenantFeatures } from "@corelearn/contracts";
import type { PhosphorIcon } from "@corelearn/ui/lib/icon";

/**
 * Every destination in the app, in one place.
 *
 * Navigation is filtered by the permission list `/auth/me` returns, not by the
 * role name — the UI hides what the API would refuse, and stays a mirror of
 * the permissions rather than a second, drifting copy of the rules. It is
 * still not the security boundary; the API enforces.
 */

export type NavItem = {
  /** Typed against the real route manifest, so a dead nav link is a build error. */
  readonly href: Route;
  readonly label: string;
  readonly icon: PhosphorIcon;
  /** Only shown when the session carries this permission. */
  readonly requires?: Permission;
  /** Only shown while the organisation has this feature (DECISIONS 263). */
  readonly feature?: keyof TenantFeatures;
  /** Matched as a prefix, so child routes keep the parent highlighted. */
  readonly matchPrefix?: boolean;
};

export type NavGroup = {
  readonly label: string;
  readonly items: readonly NavItem[];
};

/** The learner top bar and mobile tabs. */
export const LEARNER_NAV: readonly NavItem[] = [
  { href: "/", label: "Home", icon: House },
  { href: "/learning", label: "My learning", icon: GraduationCap, matchPrefix: true },
  { href: "/catalog", label: "Catalog", icon: Compass, matchPrefix: true },
  { href: "/paths", label: "Paths", icon: Path, matchPrefix: true },
  // In the main bar, not the avatar menu: a learner's proof of training is one
  // click from anywhere (COR-5 Q7).
  {
    href: "/certificates",
    label: "Certificates",
    icon: Certificate,
    matchPrefix: true,
    feature: "certificates",
  },
];

/**
 * The phone tab bar carries four tabs at most — a fifth makes every target
 * too narrow for a comfortable touch area. These three and More.
 */
export const LEARNER_MOBILE_NAV: readonly NavItem[] = LEARNER_NAV.slice(0, 3);

/** Behind the phone tab bar's More: the rest of the main bar. */
export const LEARNER_MOBILE_MORE: readonly NavItem[] = LEARNER_NAV.slice(3);

/** Reachable from the avatar menu rather than the main bar. */
export const LEARNER_SECONDARY_NAV: readonly NavItem[] = [
  { href: "/achievements", label: "Achievements", icon: Trophy },
  { href: "/leaderboard", label: "Leaderboard", icon: Medal },
  { href: "/notes", label: "Notes", icon: NotePencil },
  { href: "/settings", label: "Settings", icon: GearSix },
];

export const ADMIN_NAV: readonly NavGroup[] = [
  {
    label: "Overview",
    items: [{ href: "/admin", label: "Dashboard", icon: ChartBar }],
  },
  {
    label: "Content",
    items: [
      { href: "/admin/courses", label: "Courses", icon: Books, matchPrefix: true },
      {
        href: "/admin/paths",
        label: "Learning paths",
        icon: Path,
        matchPrefix: true,
        requires: "path:manage",
      },
    ],
  },
  {
    label: "People",
    items: [
      {
        href: "/admin/users",
        label: "Users",
        icon: UsersThree,
        matchPrefix: true,
        requires: "user:edit",
      },
      {
        href: "/admin/groups",
        label: "Groups",
        icon: UsersThree,
        matchPrefix: true,
        requires: "group:manage",
      },
      {
        href: "/admin/enrollments",
        label: "Enrolments",
        icon: UserPlus,
        requires: "enrollment:manage",
      },
    ],
  },
  {
    label: "Delivery",
    items: [
      {
        href: "/admin/grading",
        label: "Grading",
        icon: ClipboardText,
        requires: "submission:grade",
      },
      {
        href: "/admin/certificates",
        label: "Certificates",
        icon: Certificate,
        requires: "certificate:manage",
        feature: "certificates",
      },
      {
        href: "/admin/reports",
        label: "Reports",
        icon: ChartBar,
        requires: "report:view",
      },
    ],
  },
  {
    label: "Configuration",
    items: [
      {
        href: "/admin/gamification",
        label: "Gamification",
        icon: Trophy,
        requires: "gamification:manage",
      },
      {
        href: "/admin/settings",
        label: "Settings",
        icon: SlidersHorizontal,
        requires: "settings:manage",
      },
    ],
  },
];

/**
 * The instructor area: the same screens as administration's, on the courses
 * the instructor teaches — the API narrows them, this only names them.
 * People, certificates and settings are the organisation's, so not here.
 * DECISIONS 216.
 */
export const TEACH_NAV: readonly NavGroup[] = [
  {
    label: "Overview",
    items: [{ href: "/teach", label: "Dashboard", icon: ChartBar }],
  },
  {
    label: "Teaching",
    items: [
      { href: "/teach/courses", label: "My courses", icon: Books, matchPrefix: true },
      {
        href: "/teach/paths",
        label: "Learning paths",
        icon: Path,
        matchPrefix: true,
        requires: "path:manage",
      },
    ],
  },
  {
    label: "Learners",
    items: [
      {
        href: "/teach/enrollments",
        label: "Enrolments",
        icon: UserPlus,
        requires: "enrollment:manage",
      },
      {
        href: "/teach/grading",
        label: "Grading",
        icon: ClipboardText,
        requires: "submission:grade",
      },
      {
        href: "/teach/reports",
        label: "Progress",
        icon: ChartBar,
        requires: "report:view",
      },
    ],
  },
];

/** True when this nav item should read as the current page. */
export function isActive(item: NavItem, pathname: string): boolean {
  if (item.href === "/" || item.href === "/admin" || item.href === "/teach")
    return pathname === item.href;
  if (item.matchPrefix)
    return pathname === item.href || pathname.startsWith(`${item.href}/`);
  return pathname === item.href;
}

/**
 * The course being edited at this address, in either working area, or null
 * anywhere else. The editor takes the whole window (DECISIONS 314), so the
 * shell has to know it from the courses list, and one course from the next.
 */
export function editedCourseId(pathname: string): string | null {
  return /^\/(?:admin|teach)\/courses\/([^/]+)\/?$/.exec(pathname)?.[1] ?? null;
}

/**
 * `features` is the organisation's, from its settings. Left out — while they
 * are still loading — nothing is hidden for a feature's sake.
 */
export function canSee(
  item: NavItem,
  permissions: readonly Permission[],
  features?: TenantFeatures,
): boolean {
  return (
    (item.requires === undefined || permissions.includes(item.requires)) &&
    hasFeature(item, features)
  );
}

export function hasFeature(item: NavItem, features?: TenantFeatures): boolean {
  return item.feature === undefined || features === undefined || features[item.feature];
}

export function visibleAdminNav(
  permissions: readonly Permission[],
  nav: readonly NavGroup[] = ADMIN_NAV,
  features?: TenantFeatures,
): NavGroup[] {
  return nav
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => canSee(item, permissions, features)),
    }))
    .filter((group) => group.items.length > 0);
}

/**
 * The three views — administration, teaching, learning — and which of them
 * somebody may switch between. By role rather than permission, because the
 * view is a role: an administrator has all three, an instructor teaching and
 * learning, a learner only learning. DECISIONS 216.
 */
export type View = "admin" | "teach" | "learner";

export const VIEW_HOME: Record<View, Route> = {
  admin: "/admin",
  teach: "/teach",
  learner: "/",
};

export const VIEW_LABEL: Record<View, string> = {
  admin: "Admin",
  teach: "Instructor",
  learner: "Learner",
};

export function viewsFor(role: Role): View[] {
  switch (role) {
    case "SUPER_ADMIN":
    case "ADMIN":
      return ["admin", "teach", "learner"];
    case "INSTRUCTOR":
      return ["teach", "learner"];
    case "LEARNER":
      return ["learner"];
  }
}

/**
 * Where somebody's building and marking happens: the instructor area for an
 * instructor, administration for everybody else who has one.
 */
export function workAreaFor(role: Role): "admin" | "teach" {
  return role === "INSTRUCTOR" ? "teach" : "admin";
}

/** Anyone who can reach the admin area at all has at least one of these. */
const ADMIN_ENTRY_PERMISSIONS: readonly Permission[] = [
  "course:create",
  "course:edit",
  "user:edit",
  "report:view",
  "submission:grade",
  "settings:manage",
];

export function canAccessAdmin(permissions: readonly Permission[]): boolean {
  return ADMIN_ENTRY_PERMISSIONS.some((permission) => permissions.includes(permission));
}

/** Any one of these builds courses, as the API's `COURSE_EDITING` has it. */
const COURSE_EDITING_PERMISSIONS: readonly Permission[] = [
  "course:create",
  "course:edit",
  "course:publish",
  "course:delete",
];

/** Somebody who can open a course they are not on, as a preview. DECISIONS 200. */
export function canBuildCourses(permissions: readonly Permission[]): boolean {
  return COURSE_EDITING_PERMISSIONS.some((permission) =>
    permissions.includes(permission),
  );
}

/**
 * An href that arrived at runtime rather than being written in the source.
 *
 * typedRoutes cannot verify a value the API supplied, so this is the one place
 * a cast is allowed — and it guards first: anything that is not an app-relative
 * path is refused, so a bad or hostile value cannot turn an in-app link into an
 * off-site one.
 */
export function toInternalHref(value: string, fallback: Route = "/"): Route {
  if (value.startsWith("/") && !value.startsWith("//")) return value as Route;
  return fallback;
}
