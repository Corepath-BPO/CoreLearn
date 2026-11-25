import { z } from "zod";

import { IdSchema, IsoDateTimeSchema } from "./primitives";
import { UserSummarySchema } from "./org";
import { ActivityEventSchema } from "./engagement";

/** Admin dashboard and reporting. */

/**
 * A dashboard card that already knows what to do about its number.
 * The count and the action travel together so a screen cannot render
 * "12 overdue" with no way to act on it.
 */
export const DashboardActionSchema = z.object({
  kind: z.enum([
    "OVERDUE_LEARNERS",
    "SUBMISSIONS_TO_GRADE",
    "DRAFT_COURSES",
    "EXPIRING_CERTIFICATES",
    "PENDING_INVITES",
  ]),
  count: z.number().int().nonnegative(),
  label: z.string().min(1),
  actionLabel: z.string().min(1),
  href: z.string().min(1),
  tone: z.enum(["neutral", "attention", "urgent"]),
});
export type DashboardAction = z.infer<typeof DashboardActionSchema>;

export const CompletionPointSchema = z.object({
  date: IsoDateTimeSchema,
  completions: z.number().int().nonnegative(),
});
export type CompletionPoint = z.infer<typeof CompletionPointSchema>;

export const TopCourseSchema = z.object({
  courseId: IdSchema,
  title: z.string().min(1),
  enrolled: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  completionRate: z.number().int().min(0).max(100),
});
export type TopCourse = z.infer<typeof TopCourseSchema>;

/** The first-run checklist, so a new admin never faces an empty screen. */
export const SetupTaskSchema = z.object({
  id: z.enum([
    "INVITE_PEOPLE",
    "CREATE_COURSE",
    "PUBLISH_COURSE",
    "ENROL_GROUP",
    "BRANDING",
  ]),
  label: z.string().min(1),
  href: z.string().min(1),
  done: z.boolean(),
});
export type SetupTask = z.infer<typeof SetupTaskSchema>;

export const AdminDashboardSchema = z.object({
  actions: z.array(DashboardActionSchema),
  activeLearners30Days: z.number().int().nonnegative(),
  totalLearners: z.number().int().nonnegative(),
  completions30Days: z.array(CompletionPointSchema),
  topCourses: z.array(TopCourseSchema),
  recentActivity: z.array(ActivityEventSchema),
  /** Null once the org is past first run. */
  setupChecklist: z.array(SetupTaskSchema).nullable(),
});
export type AdminDashboard = z.infer<typeof AdminDashboardSchema>;

export const ReportRangeSchema = z.enum(["7d", "30d", "90d", "12m"]);
export type ReportRange = z.infer<typeof ReportRangeSchema>;

export const CourseCompletionRowSchema = z.object({
  courseId: IdSchema,
  title: z.string().min(1),
  category: z.string().min(1),
  enrolled: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  inProgress: z.number().int().nonnegative(),
  overdue: z.number().int().nonnegative(),
  completionRate: z.number().int().min(0).max(100),
  /**
   * The course's length as estimated from its lessons — not time anybody
   * spent. It was "averageMinutes", labelled "Average time", and was the same
   * estimate whatever people did. DECISIONS 243.
   */
  lengthMinutes: z.number().int().nonnegative(),
  /**
   * The middle of how many days people took from being enrolled to finishing,
   * among those in the period who have finished; null when nobody has.
   */
  medianDaysToFinish: z.number().nonnegative().nullable(),
});
export type CourseCompletionRow = z.infer<typeof CourseCompletionRowSchema>;

export const LearnerProgressRowSchema = z.object({
  user: UserSummarySchema,
  groupNames: z.array(z.string()),
  assigned: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  overdue: z.number().int().nonnegative(),
  minutesLearned: z.number().int().nonnegative(),
  lastActiveAt: IsoDateTimeSchema.nullable(),
});
export type LearnerProgressRow = z.infer<typeof LearnerProgressRowSchema>;

export const GroupReportRowSchema = z.object({
  groupId: IdSchema,
  name: z.string().min(1),
  memberCount: z.number().int().nonnegative(),
  completionRate: z.number().int().min(0).max(100),
  overdueCount: z.number().int().nonnegative(),
});
export type GroupReportRow = z.infer<typeof GroupReportRowSchema>;
