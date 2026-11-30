import {
  organisationFeatures,
  TenantSchema,
  UserSchema,
  UserSummarySchema,
  type Tenant,
  type User,
  type UserSummary,
} from "@corelearn/contracts";

import { ORGANISATION_DEFAULTS } from "../tenancy/organisation-defaults.js";

/**
 * Rows in, contracts out — and parsed on the way, not cast.
 *
 * The mock parsed everything it returned through the contract schemas, which
 * is what made "the mock cannot drift from the contracts" true rather than
 * aspirational. The API is held to the same standard for the same reason: a
 * column added to the database and forgotten in the mapper should be a loud
 * failure here, not a missing field a screen renders as "undefined" three
 * layers away.
 *
 * It costs a validation per object. For a page of forty rows that is nothing
 * next to the query that fetched them, and it is the difference between a
 * contract and a comment.
 */

export const iso = (value: Date): string => value.toISOString();
export const isoOrNull = (value: Date | null): string | null =>
  value === null ? null : value.toISOString();

/** The columns `toUser` needs. Keeps `select` clauses honest at compile time. */
export type UserRow = {
  id: string;
  tenantId: string;
  email: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  role: User["role"];
  status: User["status"];
  department: string | null;
  location: string | null;
  hireDate: Date | null;
  reduceMotion: boolean;
  theme: User["preferences"]["theme"];
  leaderboardOptIn: boolean;
  notifyCourseAssigned: boolean;
  notifyDueSoon: boolean;
  notifyOverdue: boolean;
  notifySubmissionGraded: boolean;
  notifyCertificateEarned: boolean;
  notifyWeeklySummary: boolean;
  lastActiveAt: Date | null;
  createdAt: Date;
};

export function toUser(row: UserRow): User {
  /*
   * `passwordHash` is absent from UserRow, and that is the design rather than
   * an omission. The mapper physically cannot leak it, because it never has
   * it — which is a stronger guarantee than remembering to delete it.
   */
  return UserSchema.parse({
    id: row.id,
    tenantId: row.tenantId,
    email: row.email,
    firstName: row.firstName,
    lastName: row.lastName,
    avatarUrl: row.avatarUrl,
    role: row.role,
    status: row.status,
    customFields: {
      department: row.department,
      location: row.location,
      hireDate: isoOrNull(row.hireDate),
    },
    lastActiveAt: isoOrNull(row.lastActiveAt),
    preferences: {
      reduceMotion: row.reduceMotion,
      theme: row.theme,
      leaderboardOptIn: row.leaderboardOptIn,
      notifications: {
        courseAssigned: row.notifyCourseAssigned,
        dueSoon: row.notifyDueSoon,
        overdue: row.notifyOverdue,
        submissionGraded: row.notifySubmissionGraded,
        certificateEarned: row.notifyCertificateEarned,
        weeklySummary: row.notifyWeeklySummary,
      },
    },
    createdAt: iso(row.createdAt),
  });
}

export type UserSummaryRow = Pick<
  UserRow,
  "id" | "firstName" | "lastName" | "avatarUrl" | "email" | "role"
>;

/** The trimmed shape for lists, avatars and activity lines. */
export function toUserSummary(row: UserSummaryRow): UserSummary {
  return UserSummarySchema.parse({
    id: row.id,
    firstName: row.firstName,
    lastName: row.lastName,
    avatarUrl: row.avatarUrl,
    email: row.email,
    role: row.role,
  });
}

export type TenantRow = {
  id: string;
  name: string;
  slug: string;
  productName: string | null;
  logoUrl: string | null;
  markUrl: string | null;
  brandColor: string;
  weeklyGoalMinutes: number;
  gamificationEnabled: boolean;
  leaderboardsEnabled: boolean;
  selfEnrolmentEnabled: boolean;
  certificateExpiryRemindersDays: number;
  dueSoonDays: number;
  weeklySummaryEnabled: boolean;
  supportEmail: string | null;
  timeZone: string;
  featuresDisabled: string[];
};

/**
 * With "their own branding" switched off, the organisation looks like
 * CoreLearn: its logo and colour stay in the row, untouched, and come back
 * the moment the feature does (DECISIONS 263).
 */
export function toTenant(row: TenantRow): Tenant {
  const features = organisationFeatures(row.featuresDisabled);
  return TenantSchema.parse({
    id: row.id,
    name: row.name,
    slug: row.slug,
    productName: row.productName,
    logoUrl: features.branding ? row.logoUrl : null,
    markUrl: features.branding ? row.markUrl : null,
    brandColor: features.branding ? row.brandColor : ORGANISATION_DEFAULTS.brandColor,
    features,
    supportEmail: row.supportEmail,
    timeZone: row.timeZone,
    settings: {
      weeklyGoalMinutes: row.weeklyGoalMinutes,
      gamificationEnabled: row.gamificationEnabled,
      leaderboardsEnabled: row.leaderboardsEnabled,
      selfEnrolmentEnabled: row.selfEnrolmentEnabled,
      certificateExpiryRemindersDays: row.certificateExpiryRemindersDays,
      dueSoonDays: row.dueSoonDays,
      weeklySummaryEnabled: row.weeklySummaryEnabled,
    },
  });
}

/** The `select` every user mapping uses, so a column cannot be missed. */
export const USER_SELECT = {
  id: true,
  tenantId: true,
  email: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  role: true,
  status: true,
  department: true,
  location: true,
  hireDate: true,
  reduceMotion: true,
  theme: true,
  leaderboardOptIn: true,
  notifyCourseAssigned: true,
  notifyDueSoon: true,
  notifyOverdue: true,
  notifySubmissionGraded: true,
  notifyCertificateEarned: true,
  notifyWeeklySummary: true,
  lastActiveAt: true,
  createdAt: true,
} as const;

export const USER_SUMMARY_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  email: true,
  role: true,
} as const;

export const TENANT_SELECT = {
  id: true,
  name: true,
  slug: true,
  productName: true,
  logoUrl: true,
  markUrl: true,
  brandColor: true,
  weeklyGoalMinutes: true,
  gamificationEnabled: true,
  leaderboardsEnabled: true,
  selfEnrolmentEnabled: true,
  certificateExpiryRemindersDays: true,
  dueSoonDays: true,
  weeklySummaryEnabled: true,
  supportEmail: true,
  timeZone: true,
  featuresDisabled: true,
} as const;
