import { z } from "zod";

/** A user has exactly one role per organization. */
/**
 * Which palette to draw. "system" follows the operating system, which is what
 * somebody who has never touched this setting should get — a person who has
 * told their machine they want dark should not have to tell us as well.
 */
export const ThemePreferenceSchema = z.enum(["system", "light", "dark"]);
export type ThemePreference = z.infer<typeof ThemePreferenceSchema>;

export const RoleSchema = z.enum(["SUPER_ADMIN", "ADMIN", "INSTRUCTOR", "LEARNER"]);
export type Role = z.infer<typeof RoleSchema>;

export const UserStatusSchema = z.enum(["ACTIVE", "INVITED", "DEACTIVATED"]);
export type UserStatus = z.infer<typeof UserStatusSchema>;

export const CourseStatusSchema = z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]);
export type CourseStatus = z.infer<typeof CourseStatusSchema>;

export const CourseVisibilitySchema = z.enum(["CATALOG", "ASSIGNED_ONLY"]);
export type CourseVisibility = z.infer<typeof CourseVisibilitySchema>;

/**
 * When a course counts as finished. `CHOSEN_UNITS` is every lesson the author
 * has left counting (`Unit.countsTowardCompletion`), so a course can carry
 * extra reading nobody has to open. DECISIONS 302.
 */
export const CompletionRuleSchema = z.enum([
  "ALL_UNITS",
  "ALL_UNITS_AND_PASS_QUIZZES",
  "CHOSEN_UNITS",
]);
export type CompletionRule = z.infer<typeof CompletionRuleSchema>;

/** SCORM is reserved for a later phase and is intentionally not built yet. */
export const UnitTypeSchema = z.enum([
  "VIDEO",
  "TEXT",
  "PDF",
  "EMBED",
  "AUDIO",
  "QUIZ",
  "ASSIGNMENT",
  "SURVEY",
]);
export type UnitType = z.infer<typeof UnitTypeSchema>;

/**
 * The icon set a badge can pick from.
 *
 * A key rather than a component name: the API never names a React component,
 * which is what lets the icon set change without a migration.
 */
export const BadgeIconKeySchema = z.enum([
  "rocket",
  "medal",
  "fire",
  "certificate",
  "target",
  "lightning",
  "crown",
  "handshake",
]);
export type BadgeIconKey = z.infer<typeof BadgeIconKeySchema>;

export const QuestionTypeSchema = z.enum([
  "SINGLE",
  "MULTIPLE",
  "TRUE_FALSE",
  "FILL_BLANK",
  "MATCHING",
  "ORDERING",
  "FREE_TEXT",
]);
export type QuestionType = z.infer<typeof QuestionTypeSchema>;

export const FeedbackModeSchema = z.enum(["INSTANT", "AFTER_SUBMIT"]);
export type FeedbackMode = z.infer<typeof FeedbackModeSchema>;

export const EnrollmentSourceSchema = z.enum(["MANUAL", "GROUP", "SELF", "PATH", "RULE"]);
export type EnrollmentSource = z.infer<typeof EnrollmentSourceSchema>;

export const EnrollmentStatusSchema = z.enum([
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
  "OVERDUE",
]);
export type EnrollmentStatus = z.infer<typeof EnrollmentStatusSchema>;

/** What a course is to the person taking it. `learnerKindOf` decides it. DECISIONS 318. */
export const LearnerKindSchema = z.enum(["COURSE"]);
export type LearnerKind = z.infer<typeof LearnerKindSchema>;

/**
 * The one thing to do next on a To do row. SIGN, BOOK and JOIN are for lessons
 * to sign and to attend, which do not exist yet, so nothing sends them.
 */
export const NextActionSchema = z.enum([
  "START",
  "RESUME",
  "SIGN",
  "BOOK",
  "JOIN",
  "RENEW",
]);
export type NextAction = z.infer<typeof NextActionSchema>;

export const SubmissionStatusSchema = z.enum(["SUBMITTED", "GRADED", "NEEDS_REVISION"]);
export type SubmissionStatus = z.infer<typeof SubmissionStatusSchema>;

export const UnitProgressStatusSchema = z.enum([
  "NOT_STARTED",
  "IN_PROGRESS",
  "COMPLETED",
]);
export type UnitProgressStatus = z.infer<typeof UnitProgressStatusSchema>;
