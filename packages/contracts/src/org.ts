import { z } from "zod";

import {
  EmailSchema,
  IdSchema,
  IsoDateTimeSchema,
  SlugSchema,
  LogoSourceSchema,
  UrlSchema,
} from "./primitives";
import { RoleSchema, ThemePreferenceSchema, UserStatusSchema } from "./enums";

/** Tenant, user and group — the organization side of the domain. */

export const TenantSettingsSchema = z.object({
  /** Minutes of learning a week the org suggests as a goal. */
  weeklyGoalMinutes: z.number().int().positive(),
  gamificationEnabled: z.boolean(),
  leaderboardsEnabled: z.boolean(),
  /** Learners can enrol themselves from the catalog. */
  selfEnrolmentEnabled: z.boolean(),
  /** How many days ahead a certificate counts as expiring soon. */
  certificateExpiryRemindersDays: z.number().int().min(1).max(365),
  /** How many days before a due date "due soon" reminders start. */
  dueSoonDays: z.number().int().min(1).max(30),
  /** Off sends nobody the weekly summary, whatever their own preference. */
  weeklySummaryEnabled: z.boolean(),
});
export type TenantSettings = z.infer<typeof TenantSettingsSchema>;

/** Whether this is a time zone the platform can write dates in, like America/Chicago. */
export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const TimeZoneSchema = z
  .string()
  .min(1)
  .refine(isTimeZone, { message: "Choose a time zone from the list" });

/**
 * Which of the features CoreLearn's staff can switch off this organisation
 * has (docs/DECISIONS.md 263). All on unless staff say otherwise; the screens
 * hide what is off, and the API refuses it.
 */
export const TenantFeaturesSchema = z.object({
  certificates: z.boolean(),
  branding: z.boolean(),
  videoUploads: z.boolean(),
  reportsExport: z.boolean(),
});
export type TenantFeatures = z.infer<typeof TenantFeaturesSchema>;

export const ALL_FEATURES_ON: TenantFeatures = {
  certificates: true,
  branding: true,
  videoUploads: true,
  reportsExport: true,
};

/**
 * How many people an organisation has room for, for the page that invites
 * them. Null `limit` is no limit.
 */
export const SeatsSchema = z.object({
  limit: z.number().int().positive().nullable(),
  used: z.number().int().nonnegative(),
});
export type Seats = z.infer<typeof SeatsSchema>;

export const TenantSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  slug: SlugSchema,
  /**
   * What the organisation calls its learning platform — "Northwind Academy"
   * rather than "Northwind Group". Null means it has not renamed it, and the
   * organisation's own name is used.
   *
   * Separate from `name` because they are used for different things: this is
   * the product somebody signs in to, `name` is the legal entity that issues
   * a certificate. Merging them would put "Northwind Academy" on a document
   * an auditor checks against Companies House.
   */
  productName: z.string().min(1).nullable(),
  /**
   * The organisation's own logo, shown wherever the product's mark otherwise
   * would be. An AssetPath rather than a URL: phase 1 has no file storage, so
   * a logo is either something the organisation already hosts or a bundled
   * demo asset served from the app, and the second has no origin to validate.
   */
  logoUrl: LogoSourceSchema.nullable(),
  /**
   * The square cut of the logo, for slots too small for a wordmark — the
   * collapsed admin rail is 64px, where "NORTHWIND GROUP" scaled to fit is a
   * smudge. Null falls back to shrinking the full logo, which is better than
   * nothing and worse than a mark drawn for the size.
   */
  markUrl: LogoSourceSchema.nullable(),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  /**
   * Who people contact for help, shown on the sign-in page. Null falls back to
   * "ask your organisation's administrator".
   */
  supportEmail: EmailSchema.nullable(),
  /** The organisation's time zone, which dates in its emails are written in. */
  timeZone: TimeZoneSchema,
  settings: TenantSettingsSchema,
  features: TenantFeaturesSchema.default(ALL_FEATURES_ON),
});
export type Tenant = z.infer<typeof TenantSchema>;

/**
 * Org-defined fields on a person. Kept as a fixed shape rather than an open
 * record: every screen that shows them needs to know what to label them, and
 * the admin UI for defining custom fields is not in phase 1.
 */
export const UserCustomFieldsSchema = z.object({
  department: z.string().nullable(),
  location: z.string().nullable(),
  hireDate: IsoDateTimeSchema.nullable(),
});
export type UserCustomFields = z.infer<typeof UserCustomFieldsSchema>;

export const NotificationPreferencesSchema = z.object({
  courseAssigned: z.boolean(),
  dueSoon: z.boolean(),
  overdue: z.boolean(),
  submissionGraded: z.boolean(),
  certificateEarned: z.boolean(),
  weeklySummary: z.boolean(),
});
export type NotificationPreferences = z.infer<typeof NotificationPreferencesSchema>;

export const UserPreferencesSchema = z.object({
  /** Mirrors the in-app "Reduce motion" setting onto data-reduce-motion. */
  reduceMotion: z.boolean(),
  /** Mirrors onto data-theme. Follows the operating system by default. */
  theme: ThemePreferenceSchema,
  leaderboardOptIn: z.boolean(),
  notifications: NotificationPreferencesSchema,
});
export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

export const UserSchema = z.object({
  id: IdSchema,
  tenantId: IdSchema,
  email: EmailSchema,
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  avatarUrl: UrlSchema.nullable(),
  role: RoleSchema,
  status: UserStatusSchema,
  customFields: UserCustomFieldsSchema,
  lastActiveAt: IsoDateTimeSchema.nullable(),
  preferences: UserPreferencesSchema,
  createdAt: IsoDateTimeSchema,
});
export type User = z.infer<typeof UserSchema>;

/** The trimmed shape used in lists, avatars and activity lines. */
export const UserSummarySchema = UserSchema.pick({
  id: true,
  firstName: true,
  lastName: true,
  avatarUrl: true,
  email: true,
  role: true,
});
export type UserSummary = z.infer<typeof UserSummarySchema>;

export const GroupSchema = z.object({
  id: IdSchema,
  tenantId: IdSchema,
  name: z.string().min(1),
  description: z.string(),
  memberIds: z.array(IdSchema),
  /** Anyone joining the group is enrolled on these automatically. */
  autoEnrollCourseIds: z.array(IdSchema),
  autoEnrollPathIds: z.array(IdSchema),
  createdAt: IsoDateTimeSchema,
});
export type Group = z.infer<typeof GroupSchema>;

/** Convenience for headers and avatars; not stored. */
export function fullName(user: Pick<User, "firstName" | "lastName">): string {
  return `${user.firstName} ${user.lastName}`;
}
