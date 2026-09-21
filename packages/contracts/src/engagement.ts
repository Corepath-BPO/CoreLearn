import { z } from "zod";

import { IdSchema, IsoDateTimeSchema } from "./primitives";
import { UserSummarySchema } from "./org";

/** Gamification, notes, notifications and the activity feed. */

export const BadgeSchema = z.object({
  id: IdSchema,
  tenantId: IdSchema,
  name: z.string().min(1),
  description: z.string().min(1),
  /** Maps to a Phosphor icon in the UI; the API never names a component. */
  iconKey: z.enum([
    "rocket",
    "medal",
    "fire",
    "certificate",
    "target",
    "lightning",
    "crown",
    "handshake",
  ]),
  /** Written for the learner, and shown on locked badges as the goal. */
  criteria: z.string().min(1),
});
export type Badge = z.infer<typeof BadgeSchema>;

export const EarnedBadgeSchema = z.object({
  badge: BadgeSchema,
  earnedAt: IsoDateTimeSchema.nullable(),
});
export type EarnedBadge = z.infer<typeof EarnedBadgeSchema>;

export const PointsEventSchema = z.object({
  id: IdSchema,
  userId: IdSchema,
  amount: z.number().int(),
  reason: z.enum([
    "UNIT_COMPLETED",
    "COURSE_COMPLETED",
    "QUIZ_PASSED",
    "PERFECT_QUIZ",
    "STREAK_EXTENDED",
    "BADGE_EARNED",
    "ASSIGNMENT_GRADED",
  ]),
  /** Human-readable, e.g. "Finished Workplace Safety Essentials". */
  description: z.string().min(1),
  createdAt: IsoDateTimeSchema,
});
export type PointsEvent = z.infer<typeof PointsEventSchema>;

export const LevelSchema = z.object({
  number: z.number().int().positive(),
  name: z.string().min(1),
  pointsRequired: z.number().int().nonnegative(),
});
export type Level = z.infer<typeof LevelSchema>;

export const WeekStateSchema = z.enum(["met", "missed", "frozen", "current", "upcoming"]);
export type WeekState = z.infer<typeof WeekStateSchema>;

export const StreakSchema = z.object({
  /** Consecutive weeks, not days. */
  weeks: z.number().int().nonnegative(),
  freezeAvailable: z.boolean(),
  /** Oldest first. */
  history: z.array(z.object({ label: z.string().min(1), state: WeekStateSchema })),
});
export type Streak = z.infer<typeof StreakSchema>;

/** Everything the achievements screen needs, in one response. */
export const GamificationSummarySchema = z.object({
  points: z.number().int().nonnegative(),
  level: LevelSchema,
  nextLevel: LevelSchema.nullable(),
  streak: StreakSchema,
  badges: z.array(EarnedBadgeSchema),
  recentEvents: z.array(PointsEventSchema),
});
export type GamificationSummary = z.infer<typeof GamificationSummarySchema>;

export const LeaderboardScopeSchema = z.enum(["GROUP", "ORGANIZATION"]);
export const LeaderboardPeriodSchema = z.enum(["WEEK", "MONTH", "ALL_TIME"]);
export type LeaderboardScope = z.infer<typeof LeaderboardScopeSchema>;
export type LeaderboardPeriod = z.infer<typeof LeaderboardPeriodSchema>;

export const LeaderboardEntrySchema = z.object({
  rank: z.number().int().positive(),
  user: UserSummarySchema,
  points: z.number().int().nonnegative(),
  /** Marks the viewer's own row so it can be pinned. */
  isViewer: z.boolean(),
});
export type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;

export const LeaderboardSchema = z.object({
  scope: LeaderboardScopeSchema,
  period: LeaderboardPeriodSchema,
  entries: z.array(LeaderboardEntrySchema),
  /** Null when the viewer has opted out; the board still renders. */
  viewerRank: z.number().int().positive().nullable(),
  viewerOptedIn: z.boolean(),
});
export type Leaderboard = z.infer<typeof LeaderboardSchema>;

export const NoteSchema = z.object({
  id: IdSchema,
  userId: IdSchema,
  courseId: IdSchema,
  unitId: IdSchema,
  /** Set for video and audio units, so a note links back to the moment. */
  positionSeconds: z.number().nonnegative().nullable(),
  body: z.string().min(1),
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema,
});
export type Note = z.infer<typeof NoteSchema>;

/** A note with the context the Notes page needs to show it. */
export const NoteWithContextSchema = NoteSchema.extend({
  courseTitle: z.string().min(1),
  courseSlug: z.string().min(1),
  unitTitle: z.string().min(1),
});
export type NoteWithContext = z.infer<typeof NoteWithContextSchema>;

export const NotificationTypeSchema = z.enum([
  "COURSE_ASSIGNED",
  "DUE_SOON",
  "OVERDUE",
  "SUBMISSION_GRADED",
  "CERTIFICATE_EARNED",
  "BADGE_EARNED",
  "COURSE_COMPLETED",
]);
export type NotificationType = z.infer<typeof NotificationTypeSchema>;

export const NotificationSchema = z.object({
  id: IdSchema,
  userId: IdSchema,
  type: NotificationTypeSchema,
  title: z.string().min(1),
  body: z.string().min(1),
  /** Relative app path. */
  href: z.string().min(1),
  readAt: IsoDateTimeSchema.nullable(),
  createdAt: IsoDateTimeSchema,
});
export type Notification = z.infer<typeof NotificationSchema>;

export const ActivityActionSchema = z.enum([
  "COURSE_PUBLISHED",
  "COURSE_COMPLETED",
  "ENROLLED",
  "QUIZ_PASSED",
  "QUIZ_FAILED",
  "SUBMISSION_RECEIVED",
  "SUBMISSION_GRADED",
  "CERTIFICATE_ISSUED",
  "USER_INVITED",
  "GROUP_CREATED",
]);
export type ActivityAction = z.infer<typeof ActivityActionSchema>;

export const ActivityEventSchema = z.object({
  id: IdSchema,
  tenantId: IdSchema,
  actor: UserSummarySchema,
  action: ActivityActionSchema,
  targetType: z.enum(["COURSE", "USER", "GROUP", "SUBMISSION", "CERTIFICATE", "PATH"]),
  targetId: IdSchema,
  /** Pre-composed so the feed does not have to join anything to render. */
  summary: z.string().min(1),
  createdAt: IsoDateTimeSchema,
});
export type ActivityEvent = z.infer<typeof ActivityEventSchema>;
