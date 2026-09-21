import { z } from "zod";

import {
  EmailSchema,
  IdSchema,
  IsoDateTimeSchema,
  SlugSchema,
  UrlSchema,
} from "./primitives";
import { RoleSchema, UserStatusSchema } from "./enums";

/** Tenant, user and group — the organization side of the domain. */

export const TenantSettingsSchema = z.object({
  /** Minutes of learning a week the org suggests as a goal. */
  weeklyGoalMinutes: z.number().int().positive(),
  gamificationEnabled: z.boolean(),
  leaderboardsEnabled: z.boolean(),
  /** Learners can enrol themselves from the catalog. */
  selfEnrolmentEnabled: z.boolean(),
  certificateExpiryRemindersDays: z.number().int().nonnegative(),
});
export type TenantSettings = z.infer<typeof TenantSettingsSchema>;

export const TenantSchema = z.object({
  id: IdSchema,
  name: z.string().min(1),
  slug: SlugSchema,
  logoUrl: UrlSchema.nullable(),
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  settings: TenantSettingsSchema,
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
